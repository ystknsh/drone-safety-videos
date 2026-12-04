#!/usr/bin/env node
// Generates a video's background music with the ElevenLabs music API, from the `bgm` entry of videos/<id>/video.mjs
// ({ prompt, seconds }), into output/bgm/<id>.mp3. Generated audio is not committed (output/ is ignored); the prompt is.
// Needs ELEVENLABS_API_KEY (in .env or the environment). Each run is a paid generation: rerun only to change the music.
// Usage: node scripts/make-bgm.mjs <id>
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./preview-config.mjs";
import { bgmPath, loadVideo } from "./video-config.mjs";

const API = "https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128";

const [id] = process.argv.slice(2);
if (!id) {
  console.error("usage: node scripts/make-bgm.mjs <id>");
  process.exit(2);
}
const video = await loadVideo(id);
if (!video.bgm) {
  console.error(`${id}: video.mjs has no bgm entry`);
  process.exit(2);
}
if (!process.env.ELEVENLABS_API_KEY && existsSync(join(ROOT, ".env"))) process.loadEnvFile(join(ROOT, ".env"));
if (!process.env.ELEVENLABS_API_KEY) {
  console.error("ELEVENLABS_API_KEY is not set (.env or environment)");
  process.exit(2);
}

// Messages from the request (a bad header value, an error body) may contain the key: never print it.
const key = process.env.ELEVENLABS_API_KEY;
const redact = (text) => String(text).split(key).join("<ELEVENLABS_API_KEY>");
let response;
try {
  response = await fetch(API, {
    method: "POST",
    headers: { "xi-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ prompt: video.bgm.prompt, music_length_ms: Math.round(video.bgm.seconds * 1000), model_id: "music_v1", force_instrumental: true }),
  });
} catch (error) {
  console.error(`ElevenLabs music: request failed: ${redact(error.message)}`);
  process.exit(1);
}
if (!response.ok) {
  console.error(`ElevenLabs music: HTTP ${response.status} ${redact(await response.text()).slice(0, 500)}`);
  process.exit(1);
}
const out = bgmPath(id);
mkdirSync(join(ROOT, "output", "bgm"), { recursive: true });
writeFileSync(out, Buffer.from(await response.arrayBuffer()));
console.log(`wrote ${out}`);
