// The videos and where their parts live. Each video is videos/<id>/video.mjs (beats, narration, timing) with its
// scenes in videos/<id>/scenes/<beat id>.js; 3D beats also load the shared files listed in `prelude` (same folder).
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./preview-config.mjs";

export const VIDEO_IDS = ["01-hand-grab"];

export async function loadVideo(id) {
  const dir = join(ROOT, "videos", id);
  const { default: video } = await import(pathToFileURL(join(dir, "video.mjs")).href);
  return { ...video, id, dir, scenesDir: join(dir, "scenes") };
}

// Where a video's generated background music goes (scripts/make-bgm.mjs writes it; it is not committed).
export const bgmPath = (id) => join(ROOT, "output", "bgm", `${id}.mp3`);

// The 3D beats of a video, in the form check-scenes.mjs and beatScript() take.
export const threeBeats = (video) => video.beats.filter((b) => b.kind === "three")
  .map((b) => ({ id: b.id, name: `${video.id}/${b.id}`, seconds: b.seconds, dir: video.scenesDir, prelude: video.prelude ?? [] }));

export async function allVideoThreeBeats() {
  const videos = await Promise.all(VIDEO_IDS.map(loadVideo));
  return videos.flatMap(threeBeats);
}
