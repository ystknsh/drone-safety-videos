#!/usr/bin/env node
// Builds assets/preview/preview.json — a silent MulmoScript that shows every 3D asset, for checking how they look.
// Each scene is assets/preview/scenes/<id>.js; its first line `// html: ...` is the markup on top of the canvas.
// The asset sources (assets/three/*.js) are pasted in front of every scene, then `const D` (beat length, seconds).
// Render: npx mulmocast@latest movie assets/preview/preview.json -o output/preview
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PREVIEW_DIR = join(ROOT, "assets", "preview");
const THREE_VERSION = "0.147.0";
const FPS = 30;
const CANVAS = { width: 1280, height: 720 };
const ASSET_FILES = ["kit.js", "ground.js", "drone.js", "dummy.js"];
const SCENES = [
  { id: "drone_turntable", seconds: 6 },
  { id: "drone_states", seconds: 6 },
  { id: "dummy_turntable", seconds: 6 },
  { id: "composition", seconds: 6 },
];
const HTML_MARKER = "// html: ";

const read = (path) => {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    throw new Error(`cannot read ${path}: ${error.message}`);
  }
};

const threeScript = `<script src='https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.min.js'></script>`;
const commonHtml = read(join(PREVIEW_DIR, "scenes", "common.html"));
const assetSource = ASSET_FILES.map((name) => read(join(ROOT, "assets", "three", name))).join("\n");

const sceneHtml = (id, source) => {
  const firstLine = source.split("\n", 1)[0];
  if (!firstLine.startsWith(HTML_MARKER)) throw new Error(`scenes/${id}.js: first line must start with "${HTML_MARKER}"`);
  return firstLine.slice(HTML_MARKER.length);
};

const beatOf = ({ id, seconds }) => {
  const source = read(join(PREVIEW_DIR, "scenes", `${id}.js`));
  return {
    id,
    text: "",
    duration: seconds,
    image: {
      type: "html_tailwind",
      animation: { fps: FPS },
      html: `${commonHtml}${threeScript}<div class="stage">${sceneHtml(id, source)}</div>`,
      script: `${assetSource}\nconst D = ${seconds};\n${source}`,
    },
  };
};

const script = {
  $mulmocast: { version: "1.1" },
  title: "drone-safety-videos — asset preview",
  description: "Silent preview of the shared 3D assets: drone, crash-test dummy, ground and measuring marks.",
  lang: "ja",
  canvasSize: CANVAS,
  speechParams: { speakers: { Narrator: { provider: "gemini", model: "gemini-3.8-flash-tts", voiceId: "Kore", isDefault: true } } },
  beats: SCENES.map(beatOf),
};

const outPath = join(PREVIEW_DIR, "preview.json");
writeFileSync(outPath, `${JSON.stringify(script, null, 1)}\n`);
console.log(`wrote ${outPath} (${script.beats.length} beats)`);
