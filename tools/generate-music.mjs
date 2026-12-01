/* =========================================================
   generate-music.mjs — фоновая музыка, сочинённая и синтезированная
   AI-ассистентом (Claude) алгоритмически, без внешних библиотек.
   • ре-минорная пентатоника (D F G A C) — «степной» лад
   • щипковый звук, похожий на домбру (алгоритм Карплуса–Стронга)
   • мягкий фон (пэд), бас, лёгкий ритм, эхо
   Запуск: node tools/generate-music.mjs  → tools/music.wav
   затем ffmpeg превращает WAV в assets/audio/music.mp3
   ========================================================= */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SR = 44100;           // частота дискретизации
const BPM = 84;
const BEAT = 60 / BPM;      // длительность доли, с
const BAR = BEAT * 4;
const BARS = 34;            // ~97 секунд
const LEN = Math.ceil((BARS * BAR + 4) * SR);
const L = new Float32Array(LEN), R = new Float32Array(LEN);

// Детерминированный «случай», чтобы трек всегда был одинаковым
let seed = 2026;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

/* --- Аккорды (по одному на такт): Dm – B♭ – F – C ... --- */
const PROG = [
  [50, 53, 57, 62], [46, 50, 53, 58], [41, 45, 48, 53], [48, 52, 55, 60],
  [50, 53, 57, 62], [46, 50, 53, 58], [48, 52, 55, 60], [50, 53, 57, 62],
];

/* --- Пэд: мягкие синусы с медленной атакой --- */
function pad(bar, notes, vol) {
  const t0 = bar * BAR, dur = BAR + 0.6;
  for (const n of notes) {
    const f = midi(n + 12);
    for (let i = 0; i < dur * SR; i++) {
      const t = i / SR, idx = Math.floor(t0 * SR) + i;
      if (idx >= LEN) break;
      const env = Math.min(1, t / 0.9) * Math.min(1, (dur - t) / 0.8);
      const v = (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 1.003 * t) + 0.15 * Math.sin(4 * Math.PI * f * t)) * env * vol;
      L[idx] += v * 0.9; R[idx] += v * 1.1;
    }
  }
}

/* --- Бас: синус на 1-й и 3-й доле --- */
function bass(bar, root, vol) {
  for (const beat of [0, 2]) {
    const t0 = bar * BAR + beat * BEAT, f = midi(root - 12);
    for (let i = 0; i < BEAT * 1.8 * SR; i++) {
      const t = i / SR, idx = Math.floor(t0 * SR) + i;
      if (idx >= LEN) break;
      const v = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 2.2) * Math.min(1, t / 0.01) * vol;
      L[idx] += v; R[idx] += v;
    }
  }
}

/* --- Щипок «домбры» (Карплус–Стронг) --- */
function pluck(time, note, vol, pan = 0) {
  const f = midi(note), N = Math.round(SR / f);
  const buf = new Float32Array(N);
  for (let i = 0; i < N; i++) buf[i] = rnd() * 2 - 1;
  const len = Math.floor(2.2 * SR), start = Math.floor(time * SR);
  let p = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx >= LEN) break;
    const next = (p + 1) % N;
    const out = buf[p];
    buf[p] = 0.996 * 0.5 * (buf[p] + buf[next]); // затухание и сглаживание струны
    p = next;
    const v = out * vol;
    L[idx] += v * (1 - pan); R[idx] += v * (1 + pan);
  }
}

/* --- Лёгкая перкуссия: мягкая «бочка» и шейкер --- */
function kick(time, vol) {
  const start = Math.floor(time * SR);
  for (let i = 0; i < 0.35 * SR; i++) {
    const t = i / SR, idx = start + i;
    if (idx >= LEN) break;
    const f = 50 + 70 * Math.exp(-t * 30);
    const v = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 9) * vol;
    L[idx] += v; R[idx] += v;
  }
}
function shaker(time, vol) {
  const start = Math.floor(time * SR);
  let prev = 0;
  for (let i = 0; i < 0.08 * SR; i++) {
    const idx = start + i;
    if (idx >= LEN) break;
    const n = rnd() * 2 - 1, hp = n - prev; prev = n; // грубый высокочастотный фильтр
    const v = hp * Math.exp(-i / SR * 60) * vol;
    L[idx] += v * 0.7; R[idx] += v * 1.3;
  }
}

/* --- Мелодия: пентатоника D F G A C, плавное движение по ступеням --- */
const SCALE = [62, 65, 67, 69, 72, 74, 77, 79, 81];
let pos = 3;
function phrase(bar, density) {
  for (let e = 0; e < 8; e++) {                  // восьмые доли в такте
    if (rnd() > density) continue;
    pos = Math.max(0, Math.min(SCALE.length - 1, pos + Math.round((rnd() - 0.5) * 3)));
    const t = bar * BAR + e * BEAT / 2 + (rnd() - 0.5) * 0.012; // лёгкая «живость»
    pluck(t, SCALE[pos], 0.32, (rnd() - 0.5) * 0.6);
    if (e === 0 && rnd() < 0.5) pluck(t, SCALE[pos] - 12, 0.18);
  }
}

/* --- Форма трека: вступление → тема → развитие → затихание --- */
for (let bar = 0; bar < BARS; bar++) {
  const ch = PROG[bar % PROG.length];
  const fadeOut = bar >= BARS - 3;
  pad(bar, ch, fadeOut ? 0.035 : 0.05);
  if (bar >= 2 && !fadeOut) bass(bar, ch[0], 0.22);
  if (bar >= 4 && bar < BARS - 2) phrase(bar, bar < 12 ? 0.45 : bar < 26 ? 0.65 : 0.4);
  if (bar >= 8 && bar < BARS - 4) {
    kick(bar * BAR, 0.35); kick(bar * BAR + 2 * BEAT, 0.25);
    for (let e = 1; e < 8; e += 2) shaker(bar * BAR + e * BEAT / 2, 0.05);
  }
}

/* --- Эхо (стерео-задержка) --- */
const D = Math.floor(BEAT * 0.75 * SR);
for (let i = D; i < LEN; i++) { L[i] += R[i - D] * 0.28; R[i] += L[i - D] * 0.28; }

/* --- Нормализация и запись WAV (16 бит, стерео) --- */
let peak = 0;
for (let i = 0; i < LEN; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.89 / peak;
const out = Buffer.alloc(44 + LEN * 4);
out.write("RIFF", 0); out.writeUInt32LE(36 + LEN * 4, 4); out.write("WAVE", 8);
out.write("fmt ", 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22);
out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34);
out.write("data", 36); out.writeUInt32LE(LEN * 4, 40);
for (let i = 0; i < LEN; i++) {
  out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * g)) * 32767), 44 + i * 4);
  out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * g)) * 32767), 46 + i * 4);
}
const file = join(dirname(fileURLToPath(import.meta.url)), "music.wav");
writeFileSync(file, out);
console.log("wav:", file, (LEN / SR).toFixed(1) + " s");
