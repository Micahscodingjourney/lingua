/**
 * Puts a scene's recorded lines on one track, with pauses for the puppets to
 * act in and the sounds of the stage between them.
 *
 *   node scripts/scenes/build-audio.mjs <folder with the recordings>
 *
 * The folder holds one <line id>.mp3 per line and recordings.json, which says
 * when each beat is spoken. Writes public/audio/scenes/v1/<scene>.mp3 and
 * lib/lingua/watch/scenes/timing.json. Needs ffmpeg.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SCRIPTS } from "../../lib/lingua/watch/scenes/scripts.ts";
import { RATE, SOUNDS } from "./sounds.mjs";

const VOICE_GAIN = 1.6;
/** Every recording starts and ends with this much silence. */
const EDGE_MS = 50;
const OUT = "public/audio/scenes/v1";

const from = process.argv[2];
if (!from) throw new Error("Say where the recordings are.");
const recordings = JSON.parse(readFileSync(join(from, "recordings.json"), "utf8"));
const samples = (ms) => Math.round((ms / 1000) * RATE);

function ffmpeg(args, input) {
  const { status, stdout, stderr } = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", ...args], { input, maxBuffer: 1 << 28 });
  if (status !== 0) throw new Error(stderr.toString());
  return stdout;
}
function decode(file) {
  const raw = ffmpeg(["-i", file, "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-"]);
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
}
function add(track, sound, atMs, gain = 1) {
  const at = samples(atMs);
  for (let i = 0; i < sound.length; i++) if (at + i >= 0 && at + i < track.length) track[at + i] += sound[i] * gain;
}

mkdirSync(OUT, { recursive: true });
const timing = {};
for (const scene of Object.values(SCRIPTS)) {
  const lines = [];
  const voices = [];
  let now = 0;
  for (const line of scene.lines) {
    const { take } = recordings[line.id];
    now += line.gap;
    voices.push({ sound: decode(join(from, `${line.id}.mp3`)), at: now - EDGE_MS });
    const end = now - EDGE_MS + take.ms - EDGE_MS;
    lines.push({ start: now, end, beats: take.at.map((t) => now - EDGE_MS + t) });
    now = end;
  }
  const durationMs = now + scene.tail;

  const track = new Float32Array(samples(durationMs));
  for (const v of voices) add(track, v.sound, v.at, VOICE_GAIN);
  for (const { name, line, from: edge, at } of scene.sounds) add(track, SOUNDS[name](), lines[scene.lines.findIndex((l) => l.id === line)][edge] + at);
  // Round off the loudest peaks instead of cutting them.
  for (let i = 0; i < track.length; i++) {
    const x = Math.abs(track[i]);
    if (x > 0.7) track[i] = Math.sign(track[i]) * (0.7 + 0.28 * Math.tanh((x - 0.7) / 0.28));
  }

  // A constant bitrate, so jumping to a line lands exactly on it.
  ffmpeg(["-y", "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "64k", join(OUT, `${scene.id}.mp3`)], Buffer.from(track.buffer));
  timing[scene.id] = { durationMs, lines };
  console.log(scene.id, `${(durationMs / 1000).toFixed(1)} s`);
}
const row = (l) => `      ${JSON.stringify(l)}`;
writeFileSync(
  "lib/lingua/watch/scenes/timing.json",
  `{\n${Object.entries(timing)
    .map(([id, t]) => `  "${id}": {\n    "durationMs": ${t.durationMs},\n    "lines": [\n${t.lines.map(row).join(",\n")}\n    ]\n  }`)
    .join(",\n")}\n}\n`,
);
