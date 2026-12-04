// What the scenes are made of — shared by build-preview.mjs / build-video.mjs (write the MulmoScript) and
// check-scenes.mjs (checks every 3D scene of the preview and of each video).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PREVIEW_DIR = join(ROOT, "assets", "preview");
export const FPS = 30;
// Load order matters only for top-level constants: kit first, scene.js (the runner) last.
export const ASSET_FILES = ["kit.js", "ground.js", "contact.js", "drone.js", "dummy.js", "vehicle.js", "scene.js"];
export const SCENES = [
  { id: "drone_turntable", seconds: 6 },
  { id: "drone_states", seconds: 6 },
  { id: "dummy_turntable", seconds: 6 },
  { id: "composition", seconds: 7 },
];

export const read = (path) => {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    throw new Error(`cannot read ${path}: ${error.message}`);
  }
};

export const assetSource = () => ASSET_FILES.map((name) => read(join(ROOT, "assets", "three", name))).join("\n");
const PREVIEW_SCENES = join(PREVIEW_DIR, "scenes");
export const sceneSource = (id, dir = PREVIEW_SCENES) => read(join(dir, `${id}.js`));
// The script of one 3D beat: every asset, the files the beat shares with its video (`prelude`, in `dir`), the beat
// length, then the scene. `dir` defaults to the preview's scenes.
export const beatScript = ({ id, seconds, dir = PREVIEW_SCENES, prelude = [] }) =>
  [assetSource(), ...prelude.map((name) => read(join(dir, name))), `const D = ${seconds};`, sceneSource(id, dir)].join("\n");
