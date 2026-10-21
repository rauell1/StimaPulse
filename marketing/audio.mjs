// Synthesised soundtrack for the StimaPulse film. No samples, no licences:
// every sound is generated here on the same cue sheet as film/film.js, then
// normalised to -14 LUFS (streaming loudness) by ffmpeg.
//
//   node marketing/audio.mjs      writes marketing/out/music.* and soundtrack.* (with voiceover.wav when present)

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SR = 48000;
const DUR = 37.0;
const BEAT = 0.6; // 100 BPM
const GROOVE = 8.2; // the logo lands here and the beat starts
const CUTS = [12.6, 18.4, 23.2, 27.8, 31.6]; // scene starts that get a whoosh

const N = Math.ceil(DUR * SR);
const L = new Float32Array(N), R = new Float32Array(N);
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; };

function add(t0, len, fn, gain = 1, pan = 0) {
  const s0 = Math.floor(t0 * SR), n = Math.floor(len * SR);
  const gl = gain * Math.cos((pan + 1) * Math.PI / 4), gr = gain * Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < n && s0 + i < N; i++) { if (s0 + i < 0) continue; const v = fn(i / SR, i); L[s0 + i] += v * gl; R[s0 + i] += v * gr; }
}
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));

// ---- instruments ----
function kick(t0, g = 0.9) { add(t0, 0.45, (t) => { const f = 45 + 110 * Math.exp(-t * 28); return Math.sin(2 * Math.PI * f * t - 0) * env(t, 0.002, 0.16); }, g); }
function thump(t0, g = 0.8) { add(t0, 0.5, (t) => Math.sin(2 * Math.PI * (38 + 60 * Math.exp(-t * 18)) * t) * env(t, 0.004, 0.18), g); }
function clap(t0, g = 0.25) { let lp = 0; add(t0, 0.25, (t) => { lp += 0.5 * (rnd() - lp); const burst = t < 0.03 ? (Math.floor(t * 300) % 2 ? 1 : 0.6) : 1; return (rnd() - lp) * burst * env(t, 0.001, 0.07); }, g, 0.1); }
function hat(t0, g = 0.07, pan = 0.3) { let p = 0; add(t0, 0.08, (t) => { const x = rnd(); const hp = x - p; p = x; return hp * env(t, 0.0005, 0.02); }, g, pan); }
function pluck(t0, midi, g = 0.18, pan = 0, d = 0.28) { const f = hz(midi); add(t0, d * 5, (t) => { const ph = f * t; return (Math.sin(2 * Math.PI * ph) * 0.7 + Math.sin(4 * Math.PI * ph) * 0.2 * Math.exp(-t * 12) + ((ph % 1) * 2 - 1) * 0.08 * Math.exp(-t * 20)) * env(t, 0.003, d); }, g, pan); }
function bell(t0, midi, g = 0.12, pan = 0, d = 1.8) { const f = hz(midi); add(t0, d * 4, (t) => (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 3) + 0.2 * Math.sin(2 * Math.PI * f * 5.4 * t) * Math.exp(-t * 6)) * env(t, 0.004, d), g, pan); }
function pad(t0, len, midis, g = 0.05) {
  add(t0, len, (t) => {
    const a = Math.min(1, t / 0.8, (len - t) / 0.9); let v = 0;
    midis.forEach((m, i) => { const f = hz(m); for (const det of [-0.12, 0.13]) { const ph = (f * (1 + det / 100) * t + i * 0.13) % 1; v += (ph * 2 - 1) * 0.5; } });
    return v * a / midis.length;
  }, g);
}
function bass(t0, midi, len, g = 0.22) { const f = hz(midi); add(t0, len, (t) => (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t)) * Math.min(1, t / 0.01) * Math.min(1, (len - t) / 0.05) * Math.exp(-t * 1.2), g); }
function whoosh(tc, len = 0.7, g = 0.22) { let lp = 0; add(tc - len * 0.6, len, (t) => { const k = t / len; const cut = 0.02 + 0.5 * Math.sin(Math.PI * k) ** 2; lp += cut * (rnd() - lp); return lp * Math.sin(Math.PI * k) ** 2; }, g, 0); }
function sweepDown(t0, f0, f1, len, g) { let ph = 0; add(t0, len, (t) => { const f = f0 * Math.pow(f1 / f0, t / len); ph += f / SR; return Math.sin(2 * Math.PI * ph) * (1 - t / len); }, g); }
function riser(t0, len, g = 0.06) { let ph = 0; add(t0, len, (t) => { const k = t / len; ph += (110 + 330 * k * k) / SR; return ((ph % 1) * 2 - 1) * k * k; }, g); }
function rumble(t0, len, g = 0.22) { let lp = 0; add(t0, len, (t) => { lp += 0.03 * (rnd() - lp); const am = 0.6 + 0.4 * Math.sin(2 * Math.PI * 24 * t); return lp * 6 * am * Math.min(1, t / 0.15, (len - t) / 0.4); }, g); }
function drone(t0, len, midi, g = 0.08) { const f = hz(midi); add(t0, len, (t) => { const a = Math.min(1, t / 0.6, (len - t) / 0.3); return (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 1.5 * t + Math.sin(t * 3))) * a; }, g); }

// ---- score ----
// 1. The bill climbs: low drone, ticking, a riser into the power cut.
drone(0, 4.7, 33, 0.09); drone(0, 4.7, 40, 0.035);
for (let t = 0.3; t < 4.6; t += BEAT / 2) hat(t, 0.05 + 0.03 * (t / 4.6), (t * 3) % 2 - 1);
for (let t = 0.6; t < 4.4; t += 0.12) pluck(t, 81 + Math.floor(t * 1.5), 0.012, 0.4, 0.05); // the counter ticking
riser(2.4, 2.2, 0.05);
// 2. Power cut, generator, heartbeat.
sweepDown(4.6, 420, 35, 0.7, 0.35); thump(4.6, 0.7);
rumble(5.3, 2.1, 0.28);
thump(7.36, 0.95); thump(7.6, 0.7);
// 3. Logo: bell chord on the hit, then the groove.
const hit = GROOVE + 0.35;
kick(hit, 1.0);
[72, 76, 79, 83, 86].forEach((m, i) => bell(hit + i * 0.03, m, 0.1, (i - 2) * 0.25, 2.2));
pad(hit, 4.1, [60, 64, 67, 71], 0.05);
// Progression C, G, Am, F, one bar (4 beats) each, from the logo to the end card.
const CHORDS = [[48, [60, 64, 67, 72]], [43, [59, 62, 67, 71]], [45, [60, 64, 69, 72]], [41, [60, 65, 69, 72]]];
for (let b = 0, t = GROOVE + 4 * BEAT; t < 31.6; b++, t += 4 * BEAT) {
  const [root, notes] = CHORDS[b % 4];
  bass(t, root, BEAT * 1.9); bass(t + BEAT * 2.5, root, BEAT * 1.4, 0.16);
  pad(t, 4 * BEAT + 0.3, notes, 0.03);
  for (let k = 0; k < 8; k++) pluck(t + k * BEAT / 2, notes[[0, 2, 1, 3, 2, 1, 3, 2][k]] + 12, 0.055, (k % 2 ? 0.35 : -0.35), 0.18);
}
for (let t = GROOVE + 4 * BEAT; t < 31.4; t += BEAT) kick(t, 0.75);
for (let t = 12.6 + BEAT; t < 31.4; t += BEAT * 2) clap(t, 0.2);
for (let t = 12.6; t < 31.4; t += BEAT / 2) hat(t + BEAT / 4, 0.045);
// Scene cues.
CUTS.forEach((t) => whoosh(t, 0.7, 0.22));
[0, 1, 2, 3].forEach((i) => pluck(12.6 + 1.0 + i * 0.22, [84, 88, 91, 96][i], 0.11, (i - 1.5) * 0.3, 0.4)); // answer cards
[96, 100, 103].forEach((m, i) => bell(12.6 + 2.95 + i * 0.05, m, 0.05, 0.3, 0.9)); // payback pill
riser(18.4 + 0.3, 3.8, 0.025); // the day sweeps by
bell(27.8 + 2.25, 91, 0.12, 0, 1.2); bell(27.8 + 2.3, 95, 0.08, 0.2, 1.2); // best value check
// 4. End card: resolve on F to C, let it ring.
kick(31.6, 1.0); bass(31.6, 36, 3.5, 0.24);
[60, 64, 67, 72, 76, 79].forEach((m, i) => bell(31.6 + i * 0.04, m, 0.08, (i - 2.5) * 0.2, 2.8));
pad(31.6, 5.3, [48, 55, 60, 64, 67], 0.05);
bell(31.6 + 1.25, 84, 0.06, 0.3, 1.6); // CTA pop
kick(35.6, 0.25);

// ---- master: gentle bus compression + soft clip, then fades ----
function master(x) { return Math.tanh(x * 1.4) / 1.1; }
for (let i = 0; i < N; i++) {
  const t = i / SR, fade = Math.min(1, t / 0.08, (DUR - t) / 1.2);
  L[i] = master(L[i]) * fade; R[i] = master(R[i]) * fade;
}

function writeWav(file) {
  const buf = Buffer.alloc(44 + N * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

// Music is written as music.wav/.mp3. When out/voiceover.wav exists (see
// voiceover.py) it is cleaned up, the music ducks under it, and the mix becomes
// the film's soundtrack; otherwise the soundtrack is the music alone.
export async function buildSoundtrack(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const raw = path.join(outDir, "soundtrack-raw.wav"), vo = path.join(outDir, "voiceover.wav");
  writeWav(raw);
  const norm = "loudnorm=I=-14:TP=-1.5:LRA=11";
  const ffmpeg = (inputs, filter, out, codec) => {
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs.flatMap((i) => ["-i", i]), ...filter, "-ar", "48000", ...codec, out]);
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error(`ffmpeg ${r.signal ? `killed by ${r.signal}` : `exited ${r.status}`}\n${r.stderr}`);
  };
  const encode = (inputs, filter, name) => {
    ffmpeg(inputs, filter, path.join(outDir, `${name}.wav`), ["-c:a", "pcm_s16le"]);
    ffmpeg(inputs, filter, path.join(outDir, `${name}.mp3`), ["-c:a", "libmp3lame", "-b:a", "192k"]);
  };
  encode([raw], ["-af", norm], "music");
  if (fs.existsSync(vo)) {
    const mix = [
      "[1:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,equalizer=f=3200:t=q:w=1:g=2,",
      "acompressor=threshold=-22dB:ratio=3:attack=5:release=150:makeup=2,volume=2.2,asplit=2[vo][key];",
      "[0:a][key]sidechaincompress=threshold=0.008:ratio=14:attack=25:release=450[bed];",
      `[bed][vo]amix=inputs=2:normalize=0,${norm}`,
    ].join("");
    encode([path.join(outDir, "music.wav"), vo], ["-filter_complex", mix], "soundtrack");
  } else {
    encode([raw], ["-af", norm], "soundtrack");
  }
  fs.rmSync(raw);
  console.log(`wrote ${path.relative(process.cwd(), outDir)}/soundtrack and music (.wav, .mp3)${fs.existsSync(vo) ? " with voiceover" : ""}`);
  return path.join(outDir, "soundtrack.wav");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await buildSoundtrack(path.join(path.dirname(fileURLToPath(import.meta.url)), "out"));
}
