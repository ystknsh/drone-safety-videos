// What the preview is made of — shared by build-preview.mjs (writes the MulmoScript) and check-scenes.mjs (checks it).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PREVIEW_DIR = join(ROOT, "assets", "preview");
export const FPS = 30;
// Load order matters only for top-level constants: kit first, scene.js (the runner) last.
export const ASSET_FILES = ["kit.js", "ground.js", "contact.js", "drone.js", "dummy.js", "scene.js"];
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
export const sceneSource = (id) => read(join(PREVIEW_DIR, "scenes", `${id}.js`));
// The script of one beat: every asset, the beat length, then the scene.
export const beatScript = ({ id, seconds }) => `${assetSource()}\nconst D = ${seconds};\n${sceneSource(id)}`;
