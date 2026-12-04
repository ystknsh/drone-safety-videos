#!/usr/bin/env node
// Builds videos/<id>/<id>.json — the MulmoScript of one video — from videos/<id>/video.mjs and its scenes.
// 3D beats ("three") load every asset, the video's prelude files and the scene (see preview-config.mjs beatScript);
// HTML beats ("html") are a scene file that defines render() itself. The 3D scenes are checked first
// (scripts/check-scenes.mjs) and nothing is written when a check fails.
// Usage: node scripts/build-video.mjs <id> [--silent] [--only beat,beat]
//   --silent: no narration; --only: just those beats (for checking a few scenes quickly). Either writes to
//   output/<id>-draft.json instead of the video's own script.
// A video with a `bgm` entry needs its music generated first (scripts/make-bgm.mjs); without one, mulmocast would mix
// in its own default music, so `bgm` is required.
// Render: npx mulmocast@latest movie videos/<id>/<id>.json -o output/<id>
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { FPS, PREVIEW_DIR, ROOT, beatScript, read, sceneSource } from "./preview-config.mjs";
import { bgmPath, loadVideo, threeBeats } from "./video-config.mjs";
import { checkScenes } from "./check-scenes.mjs";

const THREE_VERSION = "0.147.0";
const CANVAS = { width: 1280, height: 720 };
const HTML_MARKER = "// html: ";
const VOICE = { provider: "gemini", model: "gemini-3.8-flash-tts", voiceId: "Kore" };
const BEAT_GAP_S = 0.4;

const threeScript = `<script src='https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.min.js'></script>`;
const commonHtml = read(join(PREVIEW_DIR, "scenes", "common.html"));

// <!--include:file--> in a scene's markup is replaced by that file of the video's scenes folder (markup two scenes
// share, such as a map's base drawing).
const INCLUDE = /<!--include:([\w.-]+)-->/g;
const withIncludes = (video, html) => html.replace(INCLUDE, (_, file) => read(join(video.scenesDir, file)).trim());

function sceneHtml(video, id) {
  const firstLine = sceneSource(id, video.scenesDir).split("\n", 1)[0];
  if (!firstLine.startsWith(HTML_MARKER)) throw new Error(`${video.id}/scenes/${id}.js: first line must start with "${HTML_MARKER}"`);
  return withIncludes(video, firstLine.slice(HTML_MARKER.length));
}

function beatOf(video, beat, silent) {
  const isThree = beat.kind === "three";
  const style = video.style ? read(join(video.scenesDir, video.style)) : "";
  const script = isThree
    ? beatScript({ id: beat.id, seconds: beat.seconds, dir: video.scenesDir, prelude: video.prelude ?? [] })
    : `const D = ${beat.seconds};\n${sceneSource(beat.id, video.scenesDir)}`;
  return {
    id: beat.id,
    text: silent ? "" : beat.text,
    duration: beat.seconds,
    image: { type: "html_tailwind", animation: { fps: FPS }, html: `${commonHtml}${style}${isThree ? threeScript : ""}<div class="stage">${sceneHtml(video, beat.id)}</div>`, script },
  };
}

const USAGE = "usage: node scripts/build-video.mjs <id> [--silent] [--only beat,beat]";
const [id, ...flags] = process.argv.slice(2);
const unknownFlag = flags.find((f, i) => f !== "--silent" && f !== "--only" && flags[i - 1] !== "--only");
if (!id || id.startsWith("--") || unknownFlag) {
  console.error(unknownFlag ? `unknown argument "${unknownFlag}"\n${USAGE}` : USAGE);
  process.exit(2);
}
const silent = flags.includes("--silent");
const onlyAt = flags.indexOf("--only");
const only = onlyAt >= 0 ? (flags[onlyAt + 1] ?? "").split(",") : null;
const draft = silent || Boolean(only);
const video = await loadVideo(id);
if (only && !only.every((b) => video.beats.some((beat) => beat.id === b))) {
  console.error(`--only: unknown beat in "${only.join(",")}" (beats: ${video.beats.map((b) => b.id).join(", ")})`);
  process.exit(2);
}
if (!video.bgm || !existsSync(bgmPath(id))) {
  console.error(video.bgm ? `no background music at ${bgmPath(id)} — run: node scripts/make-bgm.mjs ${id}` : `${id}: video.mjs needs a bgm entry`);
  process.exit(1);
}
if (!checkScenes(threeBeats(video))) {
  console.error("scene check failed — script not written");
  process.exit(1);
}

const outPath = draft ? join(ROOT, "output", `${id}-draft.json`) : join(video.dir, `${id}.json`);
const script = {
  $mulmocast: { version: "1.1" },
  title: video.title,
  description: video.description,
  lang: "ja",
  canvasSize: CANVAS,
  speechParams: { speakers: { Narrator: { ...VOICE, isDefault: true } } },
  audioParams: { padding: BEAT_GAP_S, concurrency: 1, bgm: { kind: "path", path: relative(dirname(outPath), bgmPath(id)) }, bgmVolume: video.bgm.volume },
  beats: video.beats.filter((beat) => !only || only.includes(beat.id)).map((beat) => beatOf(video, beat, silent)),
};

mkdirSync(join(ROOT, "output"), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(script, null, 1)}\n`);
console.log(`wrote ${outPath} (${script.beats.length} beats)`);
