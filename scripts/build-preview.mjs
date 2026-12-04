#!/usr/bin/env node
// Builds assets/preview/preview.json — a silent MulmoScript that shows every 3D asset, for checking how they look.
// Each scene is assets/preview/scenes/<id>.js; its first line `// html: ...` is the markup on top of the canvas.
// The scenes are checked first (scripts/check-scenes.mjs: no solids sinking into each other on any frame);
// nothing is written when a check fails.
// Render: npx mulmocast@latest movie assets/preview/preview.json -o output/preview
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { FPS, PREVIEW_DIR, SCENES, beatScript, read, sceneSource } from "./preview-config.mjs";
import { checkScenes } from "./check-scenes.mjs";

const THREE_VERSION = "0.147.0";
const CANVAS = { width: 1280, height: 720 };
const HTML_MARKER = "// html: ";

const threeScript = `<script src='https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.min.js'></script>`;
const commonHtml = read(join(PREVIEW_DIR, "scenes", "common.html"));

const sceneHtml = (id) => {
  const firstLine = sceneSource(id).split("\n", 1)[0];
  if (!firstLine.startsWith(HTML_MARKER)) throw new Error(`scenes/${id}.js: first line must start with "${HTML_MARKER}"`);
  return firstLine.slice(HTML_MARKER.length);
};

const beatOf = (beat) => ({
  id: beat.id,
  text: "",
  duration: beat.seconds,
  image: {
    type: "html_tailwind",
    animation: { fps: FPS },
    html: `${commonHtml}${threeScript}<div class="stage">${sceneHtml(beat.id)}</div>`,
    script: beatScript(beat),
  },
});

if (!checkScenes()) {
  console.error("scene check failed — preview.json not written");
  process.exit(1);
}

const script = {
  $mulmocast: { version: "1.1" },
  title: "drone-safety-videos — asset preview",
  description: "Silent preview of the shared 3D assets: drone, crash-test dummy, ground, measuring marks and contact detection.",
  lang: "ja",
  canvasSize: CANVAS,
  speechParams: { speakers: { Narrator: { provider: "gemini", model: "gemini-3.8-flash-tts", voiceId: "Kore", isDefault: true } } },
  beats: SCENES.map(beatOf),
};

const outPath = join(PREVIEW_DIR, "preview.json");
writeFileSync(outPath, `${JSON.stringify(script, null, 1)}\n`);
console.log(`wrote ${outPath} (${script.beats.length} beats)`);
