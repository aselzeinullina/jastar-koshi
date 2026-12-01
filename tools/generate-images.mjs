/* =========================================================
   generate-images.mjs — генерация иллюстраций для сайта.
   Иллюстрации нарисованы AI-ассистентом (Claude) кодом в формате SVG
   и затем отрисованы в JPG через headless Chrome + ffmpeg.
   Запуск: node tools/generate-images.mjs  (создаёт tools/svg/*.svg)
           bash tools/render-images.sh     (SVG → assets/img/*.jpg)
   ========================================================= */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "svg");
mkdirSync(OUT, { recursive: true });

/* ---------- Палитра сайта ---------- */
const C = {
  navy: "#0b2545", navy2: "#13315c", teal: "#13a89e", tealD: "#0e7f78",
  warm: "#f4a259", warmD: "#e08a3c", cream: "#fdf3e4", sand: "#e9c79a",
  skin: ["#f1c7a0", "#d9a27a", "#c48a62", "#e8b48c"],
  hair: ["#2b1d14", "#3b2a20", "#1b1b1b", "#5a3a22"],
};

/* ---------- Детерминированный генератор случайных чисел ---------- */
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Базовые элементы ---------- */
const svg = (w, h, defs, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${defs}</defs>${body}</svg>`;

const lin = (id, stops, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops
    .map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient>`;

const rad = (id, stops) =>
  `<radialGradient id="${id}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</radialGradient>`;

// Холмы: синусоидальная линия горизонта, залитая до низа
function hills(w, h, baseY, amp, waves, phase, color, opacity = 1) {
  let d = `M0 ${h} L0 ${baseY}`;
  for (let x = 0; x <= w; x += 20) {
    const y = baseY - amp * Math.sin((x / w) * Math.PI * waves + phase) - (amp / 3) * Math.sin((x / w) * Math.PI * waves * 2.7 + phase * 2);
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return `<path d="${d} L${w} ${h} Z" fill="${color}" opacity="${opacity}"/>`;
}

// Горы со снежными шапками (Алатау)
function mountains(x0, x1, baseY, peaks, color, snow, r) {
  let out = "";
  const step = (x1 - x0) / peaks;
  for (let i = 0; i < peaks; i++) {
    const cx = x0 + step * (i + 0.5) + (r() - 0.5) * step * 0.4;
    const hgt = 140 + r() * 160, half = step * (0.8 + r() * 0.5);
    const top = baseY - hgt;
    out += `<path d="M${cx - half} ${baseY} L${cx} ${top} L${cx + half} ${baseY} Z" fill="${color}"/>`;
    if (snow) {
      const s = 0.28;
      out += `<path d="M${cx - half * s} ${top + hgt * s} L${cx} ${top} L${cx + half * s} ${top + hgt * s} L${cx + half * 0.12} ${top + hgt * s * 0.8} L${cx} ${top + hgt * s * 1.1} L${cx - half * 0.12} ${top + hgt * s * 0.8} Z" fill="${snow}"/>`;
    }
  }
  return out;
}

// Небоскрёбы с горящими окнами
function skyline(x0, x1, baseY, r, { colors, minH = 120, maxH = 380, win = "#ffd98a", winP = 0.45, minW = 40, maxW = 90 }) {
  let out = "", x = x0;
  while (x < x1) {
    const w = minW + r() * (maxW - minW), h = minH + r() * (maxH - minH);
    const col = colors[Math.floor(r() * colors.length)];
    out += `<rect x="${x.toFixed(1)}" y="${(baseY - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${col}"/>`;
    if (r() < 0.3) out += `<rect x="${(x + w / 2 - 2).toFixed(1)}" y="${(baseY - h - 30).toFixed(1)}" width="4" height="30" fill="${col}"/>`;
    if (win) {
      for (let wy = baseY - h + 14; wy < baseY - 12; wy += 18)
        for (let wx = x + 8; wx < x + w - 10; wx += 14)
          if (r() < winP) out += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="6" height="9" fill="${win}" opacity="${(0.6 + r() * 0.4).toFixed(2)}"/>`;
    }
    x += w + 4 + r() * 10;
  }
  return out;
}

// Бәйтерек (символ Астаны)
function bayterek(x, baseY, s, col = "#f4f1ea", gold = "#f6b73c") {
  const H = 330 * s, top = baseY - H;
  return `<g>
    <path d="M${x - 14 * s} ${baseY} L${x - 5 * s} ${top + 70 * s} L${x + 5 * s} ${top + 70 * s} L${x + 14 * s} ${baseY} Z" fill="${col}"/>
    ${[-1, -0.6, -0.25, 0.25, 0.6, 1].map((k) => `<path d="M${x} ${top + 95 * s} Q${x + k * 30 * s} ${top + 60 * s} ${x + k * 42 * s} ${top + 8 * s}" stroke="${col}" stroke-width="${3 * s}" fill="none"/>`).join("")}
    <circle cx="${x}" cy="${top + 32 * s}" r="${26 * s}" fill="${gold}"/>
    <circle cx="${x - 8 * s}" cy="${top + 24 * s}" r="${8 * s}" fill="#fff" opacity=".35"/>
  </g>`;
}

// Хан Шатыр (шатёр)
function khanShatyr(x, baseY, s, col = "#cfe3e8") {
  return `<path d="M${x - 80 * s} ${baseY} Q${x - 30 * s} ${baseY - 90 * s} ${x + 10 * s} ${baseY - 190 * s} Q${x + 40 * s} ${baseY - 80 * s} ${x + 90 * s} ${baseY} Z" fill="${col}"/>
    <line x1="${x + 10 * s}" y1="${baseY - 190 * s}" x2="${x + 14 * s}" y2="${baseY - 215 * s}" stroke="${col}" stroke-width="${3 * s}"/>`;
}

// Көк-Төбе телемұнарасы (Алматы)
function tvTower(x, baseY, s, col) {
  return `<path d="M${x - 18 * s} ${baseY} L${x - 3 * s} ${baseY - 300 * s} L${x + 3 * s} ${baseY - 300 * s} L${x + 18 * s} ${baseY} Z" fill="none" stroke="${col}" stroke-width="${3 * s}"/>
  <line x1="${x}" y1="${baseY - 300 * s}" x2="${x}" y2="${baseY - 360 * s}" stroke="${col}" stroke-width="${2 * s}"/>
  ${[0.3, 0.55, 0.75].map((k) => `<line x1="${x - 18 * s * (1 - k)}" y1="${baseY - 300 * s * k}" x2="${x + 18 * s * (1 - k)}" y2="${baseY - 300 * s * k}" stroke="${col}" stroke-width="${2 * s}"/>`).join("")}`;
}

// Ауыл үйі
function house(x, baseY, w, h, wall, roof, lit = false) {
  return `<g>
    <rect x="${x}" y="${baseY - h}" width="${w}" height="${h}" fill="${wall}"/>
    <path d="M${x - 8} ${baseY - h} L${x + w / 2} ${baseY - h - h * 0.55} L${x + w + 8} ${baseY - h} Z" fill="${roof}"/>
    <rect x="${x + w * 0.15}" y="${baseY - h * 0.7}" width="${w * 0.25}" height="${h * 0.3}" fill="${lit ? "#ffd98a" : "#9cc8d6"}" stroke="#fff" stroke-width="2"/>
    <rect x="${x + w * 0.58}" y="${baseY - h * 0.6}" width="${w * 0.22}" height="${h * 0.6}" fill="#7a5134"/>
  </g>`;
}

// Киіз үй
function yurt(x, baseY, s) {
  return `<g>
    <path d="M${x - 70 * s} ${baseY} L${x - 70 * s} ${baseY - 45 * s} Q${x} ${baseY - 120 * s} ${x + 70 * s} ${baseY - 45 * s} L${x + 70 * s} ${baseY} Z" fill="#fbf3e6"/>
    <path d="M${x - 70 * s} ${baseY - 45 * s} Q${x} ${baseY - 120 * s} ${x + 70 * s} ${baseY - 45 * s}" stroke="#c0392b" stroke-width="${5 * s}" fill="none"/>
    <path d="M${x - 70 * s} ${baseY - 30 * s} L${x + 70 * s} ${baseY - 30 * s}" stroke="#c0392b" stroke-width="${6 * s}"/>
    <rect x="${x - 14 * s}" y="${baseY - 38 * s}" width="${28 * s}" height="${38 * s}" fill="#b5651d"/>
    <ellipse cx="${x}" cy="${baseY - 82 * s}" rx="${12 * s}" ry="${5 * s}" fill="#b5651d"/>
  </g>`;
}

// Терек (тополь) и жапырақты ағаш
const poplar = (x, baseY, h, col) =>
  `<rect x="${x - 3}" y="${baseY - h * 0.25}" width="6" height="${h * 0.25}" fill="#6b4a2f"/><ellipse cx="${x}" cy="${baseY - h * 0.6}" rx="${h * 0.13}" ry="${h * 0.42}" fill="${col}"/>`;
const tree = (x, baseY, h, col) =>
  `<rect x="${x - 5}" y="${baseY - h * 0.45}" width="10" height="${h * 0.45}" fill="#6b4a2f"/><circle cx="${x}" cy="${baseY - h * 0.65}" r="${h * 0.3}" fill="${col}"/><circle cx="${x - h * 0.18}" cy="${baseY - h * 0.5}" r="${h * 0.2}" fill="${col}"/><circle cx="${x + h * 0.2}" cy="${baseY - h * 0.52}" r="${h * 0.22}" fill="${col}"/>`;

const cloud = (x, y, s, col = "#fff", op = 0.9) =>
  `<g opacity="${op}" fill="${col}"><ellipse cx="${x}" cy="${y}" rx="${60 * s}" ry="${22 * s}"/><ellipse cx="${x - 35 * s}" cy="${y + 6 * s}" rx="${40 * s}" ry="${18 * s}"/><ellipse cx="${x + 30 * s}" cy="${y - 10 * s}" rx="${38 * s}" ry="${24 * s}"/></g>`;

const birds = (pts, col) =>
  pts.map(([x, y, s]) => `<path d="M${x - 10 * s} ${y} Q${x - 5 * s} ${y - 6 * s} ${x} ${y} Q${x + 5 * s} ${y - 6 * s} ${x + 10 * s} ${y}" stroke="${col}" stroke-width="2" fill="none"/>`).join("");

const stars = (w, h, n, r) =>
  Array.from({ length: n }, () => `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(0.6 + r() * 1.4).toFixed(1)}" fill="#fff" opacity="${(0.3 + r() * 0.6).toFixed(2)}"/>`).join("");

/* ---------- Человек (стоящий), вид сбоку/спереди ---------- */
function person(x, footY, h, o = {}) {
  const skin = o.skin || C.skin[0], hair = o.hair || C.hair[0];
  const shirt = o.shirt || C.teal, pants = o.pants || C.navy, dir = o.dir || 1;
  const headR = h * 0.08, headY = footY - h + headR;
  const bodyTop = footY - h * 0.8, bodyBot = footY - h * 0.42, bw = h * 0.21;
  const legW = h * 0.075, step = o.walk ? h * 0.06 : 0;
  let s = "";
  // рюкзак за спиной
  if (o.backpack) s += `<rect x="${x - dir * bw * 0.85 - bw * 0.25}" y="${bodyTop + h * 0.03}" width="${bw * 0.55}" height="${h * 0.26}" rx="${h * 0.03}" fill="${o.backpack}"/>`;
  // ноги
  s += `<rect x="${x - legW - 2 - step}" y="${bodyBot - 4}" width="${legW}" height="${footY - bodyBot + 4}" rx="${legW / 2}" fill="${pants}"/>`;
  s += `<rect x="${x + 2 + step}" y="${bodyBot - 4}" width="${legW}" height="${footY - bodyBot + 4}" rx="${legW / 2}" fill="${pants}"/>`;
  s += `<ellipse cx="${x - legW / 2 - 2 - step + dir * 4}" cy="${footY}" rx="${legW * 0.8}" ry="${legW * 0.35}" fill="#222"/>`;
  s += `<ellipse cx="${x + legW / 2 + 2 + step + dir * 4}" cy="${footY}" rx="${legW * 0.8}" ry="${legW * 0.35}" fill="#222"/>`;
  // туловище
  s += `<rect x="${x - bw / 2}" y="${bodyTop}" width="${bw}" height="${bodyBot - bodyTop}" rx="${bw * 0.35}" fill="${shirt}"/>`;
  if (o.scarf) s += `<rect x="${x - bw / 2}" y="${bodyTop}" width="${bw}" height="${h * 0.04}" rx="4" fill="${o.scarf}"/>`;
  // руки
  const armL = h * 0.32, armW = h * 0.06;
  s += `<rect x="${x - bw / 2 - armW * 0.6}" y="${bodyTop + 6}" width="${armW}" height="${armL}" rx="${armW / 2}" fill="${shirt}" transform="rotate(${o.wave ? 150 : 8} ${x - bw / 2} ${bodyTop + 10})"/>`;
  s += `<rect x="${x + bw / 2 - armW * 0.4}" y="${bodyTop + 6}" width="${armW}" height="${armL}" rx="${armW / 2}" fill="${shirt}" transform="rotate(-8 ${x + bw / 2} ${bodyTop + 10})"/>`;
  // чемодан в руке
  if (o.suitcase) {
    const sx = x + dir * (bw / 2 + h * 0.06) - (dir < 0 ? h * 0.2 : 0), sy = footY - h * 0.33;
    s += `<rect x="${sx}" y="${sy}" width="${h * 0.2}" height="${h * 0.3}" rx="${h * 0.025}" fill="${o.suitcase}"/>`;
    s += `<rect x="${sx + h * 0.06}" y="${sy - h * 0.05}" width="${h * 0.08}" height="${h * 0.06}" rx="3" fill="none" stroke="#333" stroke-width="3"/>`;
    s += `<line x1="${sx + h * 0.05}" y1="${sy + 6}" x2="${sx + h * 0.05}" y2="${sy + h * 0.3 - 6}" stroke="#000" stroke-opacity=".15" stroke-width="3"/>`;
    s += `<circle cx="${sx + h * 0.04}" cy="${footY - 2}" r="${h * 0.015}" fill="#333"/><circle cx="${sx + h * 0.16}" cy="${footY - 2}" r="${h * 0.015}" fill="#333"/>`;
  }
  if (o.book) s += `<rect x="${x + dir * bw * 0.2}" y="${bodyTop + h * 0.1}" width="${h * 0.11}" height="${h * 0.14}" fill="${o.book}" transform="rotate(${dir * 10} ${x} ${bodyTop})"/>`;
  // голова, волосы
  s += `<rect x="${x - h * 0.025}" y="${headY + headR - 2}" width="${h * 0.05}" height="${h * 0.05}" fill="${skin}"/>`;
  s += `<circle cx="${x}" cy="${headY}" r="${headR}" fill="${skin}"/>`;
  if (o.long) s += `<path d="M${x - headR * 1.05} ${headY + headR * 1.6} L${x - headR * 1.05} ${headY - headR * 0.2} A${headR * 1.05} ${headR * 1.05} 0 0 1 ${x + headR * 1.05} ${headY - headR * 0.2} L${x + headR * 1.05} ${headY + headR * 0.4} L${x + headR * 0.3} ${headY - headR * 0.4} L${x - headR * 0.5} ${headY + headR * 1.6} Z" fill="${hair}"/>`;
  else s += `<path d="M${x - headR * 1.02} ${headY + headR * 0.1} A${headR * 1.02} ${headR * 1.02} 0 0 1 ${x + headR * 1.02} ${headY - headR * 0.1} Q${x} ${headY - headR * 0.55} ${x - headR * 1.02} ${headY + headR * 0.1} Z" fill="${hair}"/>`;
  if (o.cap) s += `<path d="M${x - headR} ${headY - headR * 0.3} A${headR} ${headR} 0 0 1 ${x + headR} ${headY - headR * 0.3} Z" fill="${o.cap}"/><rect x="${x + (dir > 0 ? 0 : -headR * 1.6)}" y="${headY - headR * 0.4}" width="${headR * 1.6}" height="${headR * 0.25}" fill="${o.cap}"/>`;
  if (o.glasses) s += `<path d="M${x + dir * headR * 0.1} ${headY} h${dir * headR * 0.8}" stroke="#222" stroke-width="2"/>`;
  return `<g>${s}</g>`;
}

/* ---------- Человек сидящий (для кабинета и ступеней) ---------- */
function seated(x, seatY, h, o = {}) {
  const skin = o.skin || C.skin[1], hair = o.hair || C.hair[0], shirt = o.shirt || C.teal, pants = o.pants || C.navy, dir = o.dir || 1;
  const headR = h * 0.08, bodyH = h * 0.38, bw = h * 0.21;
  const headY = seatY - bodyH - headR * 1.3;
  let s = "";
  // бедро и голень
  s += `<rect x="${dir > 0 ? x : x - h * 0.3}" y="${seatY - h * 0.08}" width="${h * 0.3}" height="${h * 0.09}" rx="${h * 0.04}" fill="${pants}"/>`;
  s += `<rect x="${x + dir * h * 0.26 - h * 0.04}" y="${seatY - h * 0.06}" width="${h * 0.08}" height="${h * 0.3}" rx="${h * 0.04}" fill="${pants}"/>`;
  s += `<ellipse cx="${x + dir * h * 0.3}" cy="${seatY + h * 0.24}" rx="${h * 0.06}" ry="${h * 0.025}" fill="#222"/>`;
  // туловище
  s += `<rect x="${x - bw / 2}" y="${seatY - bodyH}" width="${bw}" height="${bodyH}" rx="${bw * 0.35}" fill="${shirt}"/>`;
  // руки вперёд (к ноутбуку/книге)
  s += `<rect x="${dir > 0 ? x : x - h * 0.28}" y="${seatY - bodyH * 0.65}" width="${h * 0.28}" height="${h * 0.06}" rx="${h * 0.03}" fill="${shirt}"/>`;
  if (o.laptop) s += `<path d="M${x + dir * h * 0.2} ${seatY - h * 0.1} l${dir * h * 0.08} ${-h * 0.17} l${dir * h * 0.04} 0 l${-dir * h * 0.08} ${h * 0.17} Z" fill="#c9d3df"/><rect x="${dir > 0 ? x + h * 0.08 : x - h * 0.24}" y="${seatY - h * 0.1}" width="${h * 0.16}" height="${h * 0.02}" fill="#9aa7b6"/>`;
  if (o.book) s += `<rect x="${dir > 0 ? x + h * 0.18 : x - h * 0.3}" y="${seatY - bodyH * 0.85}" width="${h * 0.12}" height="${h * 0.15}" fill="${o.book}"/>`;
  s += `<rect x="${x - h * 0.025}" y="${headY + headR - 2}" width="${h * 0.05}" height="${h * 0.06}" fill="${skin}"/>`;
  s += `<circle cx="${x}" cy="${headY}" r="${headR}" fill="${skin}"/>`;
  if (o.long) s += `<path d="M${x - headR * 1.05} ${headY + headR * 1.6} L${x - headR * 1.05} ${headY - headR * 0.2} A${headR * 1.05} ${headR * 1.05} 0 0 1 ${x + headR * 1.05} ${headY - headR * 0.2} L${x + headR * 1.05} ${headY + headR * 0.4} L${x + headR * 0.3} ${headY - headR * 0.4} L${x - headR * 0.5} ${headY + headR * 1.6} Z" fill="${hair}"/>`;
  else s += `<path d="M${x - headR * 1.02} ${headY + headR * 0.1} A${headR * 1.02} ${headR * 1.02} 0 0 1 ${x + headR * 1.02} ${headY - headR * 0.1} Q${x} ${headY - headR * 0.55} ${x - headR * 1.02} ${headY + headR * 0.1} Z" fill="${hair}"/>`;
  return `<g>${s}</g>`;
}

/* ---------- Поезд ---------- */
function train(x, y, cars, carW, carH, col, stripe) {
  let s = "";
  for (let i = 0; i < cars; i++) {
    const cx = x + i * (carW + 10);
    s += `<rect x="${cx}" y="${y}" width="${carW}" height="${carH}" rx="16" fill="${col}"/>`;
    s += `<rect x="${cx}" y="${y + carH * 0.62}" width="${carW}" height="${carH * 0.1}" fill="${stripe}"/>`;
    for (let wx = cx + 24; wx < cx + carW - 50; wx += 62) s += `<rect x="${wx}" y="${y + carH * 0.18}" width="44" height="${carH * 0.3}" rx="6" fill="#bfe3ea"/>`;
    s += `<rect x="${cx + carW - 46}" y="${y + carH * 0.15}" width="30" height="${carH * 0.75}" rx="4" fill="#0a1f3a" opacity=".55"/>`;
    s += `<circle cx="${cx + 40}" cy="${y + carH + 8}" r="14" fill="#1d2633"/><circle cx="${cx + carW - 40}" cy="${y + carH + 8}" r="14" fill="#1d2633"/>`;
  }
  return s;
}

/* =========================================================
   СЦЕНЫ
   ========================================================= */
const scenes = {};

/* ---------- HERO: дорога из степи в город на рассвете ---------- */
scenes.hero = () => {
  const W = 1920, H = 1080, r = rng(11);
  const defs = lin("sky", [[0, "#0b2545"], [0.45, "#2b4f7a"], [0.75, "#e9a46a"], [1, "#f7d49a"]]) +
    rad("glow", [[0, "#ffe2a8", 0.95], [0.4, "#f4a259", 0.45], [1, "#f4a259", 0]]) +
    lin("road", [[0, "#3a4a5e"], [1, "#1c2735"]]);
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>${stars(W, 380, 90, r)}`;
  b += `<circle cx="1420" cy="640" r="420" fill="url(#glow)"/><circle cx="1420" cy="650" r="70" fill="#ffe6b3"/>`;
  b += birds([[1180, 300, 1.4], [1220, 320, 1], [1260, 290, 1.2], [1600, 340, 1]], "#0b2545");
  b += `<g opacity=".9">${skyline(1080, 1820, 700, r, { colors: ["#1c3a63", "#24497a", "#2d5788"], minH: 90, maxH: 300, winP: 0.5 })}${bayterek(1420, 700, 0.95)}${khanShatyr(1660, 700, 0.9, "#8fb8c9")}</g>`;
  b += hills(W, H, 720, 22, 3, 0.4, "#4c6b5c");
  b += hills(W, H, 790, 30, 2.2, 1.2, "#3c5a4c");
  b += hills(W, H, 880, 40, 1.6, 2.2, "#2c4639");
  // извилистая дорога
  b += `<path d="M560 ${H} C 760 960, 1180 900, 1280 820 C 1340 770, 1380 740, 1410 705 L1430 705 C 1420 745, 1400 790, 1340 840 C 1240 930, 1000 1000, 980 ${H} Z" fill="url(#road)"/>`;
  b += `<path d="M770 ${H} C 900 990, 1200 910, 1300 830 C 1360 780, 1395 745, 1418 707" stroke="#f4a259" stroke-width="5" stroke-dasharray="26 22" fill="none" opacity=".85"/>`;
  b += Array.from({ length: 9 }, (_, i) => poplar(200 + i * 95 + r() * 30, 860 + r() * 20, 120 + r() * 40, "#2f5243")).join("");
  // группа молодых людей идёт к городу
  b += person(1060, 975, 150, { shirt: C.teal, backpack: C.warm, walk: 1, skin: C.skin[1] });
  b += person(1135, 962, 142, { shirt: C.warm, pants: "#33415c", long: 1, suitcase: "#13315c", walk: 1, skin: C.skin[0] });
  b += person(1205, 950, 136, { shirt: "#e8eef5", pants: C.navy2, backpack: C.tealD, walk: 1, skin: C.skin[2], cap: C.navy });
  return svg(W, H, defs, b);
};

/* ---------- ai1: жастар вокзалда ---------- */
scenes.ai1 = () => {
  const W = 1200, H = 900, r = rng(21);
  const defs = lin("sky", [[0, "#8fc9d9"], [1, "#fbe3c0"]]) + lin("floor", [[0, "#d9dee6"], [1, "#b9c2cf"]]);
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  b += cloud(260, 210, 1.2) + cloud(880, 170, 1);
  b += `<g opacity=".35">${skyline(0, W, 470, r, { colors: ["#4e6f8f"], minH: 80, maxH: 220, win: null })}</g>`;
  // поезд
  b += `<rect x="0" y="600" width="${W}" height="14" fill="#5b6677"/>`;
  b += train(-120, 400, 3, 520, 190, C.tealD, C.warm);
  // перрон
  b += `<rect x="0" y="640" width="${W}" height="${H - 640}" fill="url(#floor)"/><rect x="0" y="640" width="${W}" height="14" fill="#f2c14e"/>`;
  b += Array.from({ length: 8 }, (_, i) => `<line x1="${i * 170}" y1="654" x2="${i * 170 - 60}" y2="${H}" stroke="#aab3c0" stroke-width="2"/>`).join("");
  // навес и колонны
  b += `<path d="M0 0 H${W} V95 L${W} 120 H0 Z" fill="${C.navy}"/><rect x="0" y="110" width="${W}" height="12" fill="${C.navy2}"/>`;
  b += [90, 600, 1110].map((x) => `<rect x="${x - 10}" y="120" width="20" height="530" fill="${C.navy2}"/>`).join("");
  // табло отправления
  b += `<line x1="380" y1="120" x2="380" y2="160" stroke="#333" stroke-width="4"/><line x1="560" y1="120" x2="560" y2="160" stroke="#333" stroke-width="4"/>`;
  b += `<rect x="340" y="160" width="260" height="120" rx="10" fill="#101820"/>`;
  b += `<text x="360" y="200" font-family="Arial" font-weight="bold" font-size="24" fill="${C.warm}">АСТАНА   08:15</text>`;
  b += `<text x="360" y="235" font-family="Arial" font-weight="bold" font-size="24" fill="${C.warm}">АЛМАТЫ  09:40</text>`;
  b += `<text x="360" y="268" font-family="Arial" font-weight="bold" font-size="24" fill="#7fd3cb">ШЫМКЕНТ 11:05</text>`;
  // часы
  b += `<circle cx="860" cy="210" r="56" fill="#fff" stroke="${C.navy}" stroke-width="8"/><line x1="860" y1="210" x2="860" y2="172" stroke="${C.navy}" stroke-width="6" stroke-linecap="round"/><line x1="860" y1="210" x2="888" y2="222" stroke="${C.navy}" stroke-width="5" stroke-linecap="round"/><line x1="860" y1="120" x2="860" y2="154" stroke="#333" stroke-width="5"/>`;
  // молодые люди с чемоданами
  b += person(230, 830, 250, { shirt: C.warm, suitcase: C.navy, long: 1, skin: C.skin[0], dir: 1 });
  b += person(420, 850, 270, { shirt: C.teal, backpack: C.navy2, skin: C.skin[1], cap: C.warm });
  b += person(640, 820, 240, { shirt: "#f5f7fa", pants: C.tealD, suitcase: C.warmD, skin: C.skin[2], dir: -1 });
  b += person(900, 860, 280, { shirt: C.navy2, pants: "#2a2f3a", backpack: C.teal, skin: C.skin[3], walk: 1 });
  b += person(1060, 835, 245, { shirt: "#d65a4a", suitcase: "#3b4c63", long: 1, skin: C.skin[1], hair: C.hair[3] });
  return svg(W, H, defs, b);
};

/* ---------- ai2: ауыл мен қала ---------- */
scenes.ai2 = () => {
  const W = 1200, H = 900, r = rng(31);
  const defs = lin("sky", [[0, "#f7c98b"], [0.5, "#f3dcc0"], [1, "#9cc6dd"]], 1, 0) +
    lin("road", [[0, "#7d8796"], [1, "#4b5563"]]);
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  b += `<circle cx="210" cy="250" r="70" fill="#fbe0a9"/>` + cloud(950, 170, 1.1) + cloud(760, 240, 0.7);
  // город справа
  b += skyline(640, W, 560, r, { colors: ["#2d5788", "#24497a", "#3a6797", C.navy2], minH: 160, maxH: 420, win: "#e7f3ff", winP: 0.5 });
  // ауыл слева
  b += hills(620, H, 560, 25, 2, 0.5, "#a7c58a");
  b += hills(W, H, 600, 10, 1, 0, "#8fb174");
  b += yurt(170, 600, 1.1) + house(330, 600, 120, 90, "#fdf3e4", "#b85c38") + house(480, 595, 90, 70, "#f6e3c6", "#8d4a2f");
  b += [60, 285, 455, 600].map((x) => poplar(x, 600, 150 + r() * 30, "#4f7a3e")).join("");
  b += `<g stroke="#7a5134" stroke-width="4">${Array.from({ length: 12 }, (_, i) => `<line x1="${40 + i * 45}" y1="650" x2="${40 + i * 45}" y2="615"/>`).join("")}<line x1="30" y1="625" x2="550" y2="625"/><line x1="30" y1="640" x2="550" y2="640"/></g>`;
  // дорога в город
  b += `<path d="M380 ${H} L560 600 L640 600 L860 ${H} Z" fill="url(#road)"/>`;
  b += `<path d="M620 ${H} L600 600" stroke="#f4f1ea" stroke-width="6" stroke-dasharray="40 30"/>`;
  // развилка-указатель
  b += `<rect x="868" y="610" width="10" height="170" fill="#5b6677"/>`;
  b += `<path d="M878 625 h130 l22 20 l-22 20 h-130 Z" fill="${C.teal}"/><text x="890" y="653" font-family="Arial" font-weight="bold" font-size="22" fill="#fff">ҚАЛА</text>`;
  b += `<path d="M868 680 h-130 l-22 20 l22 20 h130 Z" fill="${C.warm}"/><text x="752" y="708" font-family="Arial" font-weight="bold" font-size="22" fill="${C.navy}">АУЫЛ</text>`;
  // юноша на распутье
  b += person(610, 860, 230, { shirt: C.navy2, pants: "#3b4c63", backpack: C.warm, skin: C.skin[1], dir: 1 });
  return svg(W, H, defs, b);
};

/* ---------- ai3: студенттер университетте ---------- */
scenes.ai3 = () => {
  const W = 1200, H = 900, r = rng(41);
  const defs = lin("sky", [[0, "#6fb6d6"], [1, "#dff1f6"]]);
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>` + cloud(180, 120, 1) + cloud(1020, 90, 1.2);
  // здание университета
  b += `<rect x="160" y="250" width="880" height="380" fill="#f4ede1"/>`;
  b += `<path d="M120 255 L600 110 L1080 255 Z" fill="#e7dccb"/><path d="M170 245 L600 125 L1030 245 Z" fill="#f4ede1"/>`;
  b += `<text x="600" y="225" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="34" fill="${C.navy}" letter-spacing="6">УНИВЕРСИТЕТ</text>`;
  b += Array.from({ length: 8 }, (_, i) => `<rect x="${215 + i * 105}" y="275" width="36" height="340" fill="#fffaf2"/><rect x="${209 + i * 105}" y="268" width="48" height="12" fill="#e2d5c0"/><rect x="${209 + i * 105}" y="610" width="48" height="12" fill="#e2d5c0"/>`).join("");
  b += Array.from({ length: 7 }, (_, i) => `<rect x="${262 + i * 105}" y="320" width="48" height="80" rx="24" fill="#7fa7c4"/><rect x="${262 + i * 105}" y="460" width="48" height="90" fill="#7fa7c4"/>`).join("");
  b += `<rect x="545" y="480" width="110" height="150" rx="55" fill="#5d4330"/>`;
  // ступени
  b += Array.from({ length: 5 }, (_, i) => `<rect x="${120 - i * 30}" y="${630 + i * 34}" width="${960 + i * 60}" height="34" fill="${i % 2 ? "#d8cdbb" : "#e6dccb"}"/>`).join("");
  b += `<rect x="0" y="800" width="${W}" height="100" fill="#9cc47c"/>`;
  b += tree(70, 800, 300, "#5d9550") + tree(1130, 800, 320, "#4f8a45");
  // студенты
  b += seated(260, 664, 200, { shirt: C.warm, laptop: 1, skin: C.skin[0], long: 1 });
  b += seated(430, 698, 210, { shirt: C.teal, book: C.navy, skin: C.skin[2] });
  b += seated(820, 664, 200, { shirt: C.navy2, laptop: 1, skin: C.skin[1], dir: -1 });
  b += person(620, 880, 230, { shirt: "#d65a4a", book: C.teal, long: 1, skin: C.skin[3], hair: C.hair[3], walk: 1 });
  b += person(700, 890, 245, { shirt: "#f5f7fa", pants: C.navy, backpack: C.teal, skin: C.skin[1], walk: 1 });
  b += person(990, 880, 235, { shirt: C.tealD, backpack: C.warm, skin: C.skin[0], cap: C.navy, dir: -1 });
  return svg(W, H, defs, b);
};

/* ---------- ai4: жас маман кеңседе ---------- */
scenes.ai4 = () => {
  const W = 1200, H = 900, r = rng(51);
  const defs = lin("sky", [[0, "#7cc0dc"], [1, "#e9f5f9"]]) + lin("wall", [[0, "#eef2f6"], [1, "#dfe6ee"]]);
  let b = `<rect width="${W}" height="${H}" fill="url(#wall)"/>`;
  // большое окно с городом
  b += `<rect x="80" y="80" width="700" height="460" fill="url(#sky)"/>`;
  b += `<g opacity=".85">${skyline(80, 780, 540, r, { colors: ["#5c86ad", "#4b77a0", "#6d95b8"], minH: 100, maxH: 330, win: "#e7f3ff", winP: 0.35 })}${bayterek(560, 540, 0.8)}</g>`;
  b += cloud(240, 160, 0.8);
  b += `<rect x="80" y="80" width="700" height="460" fill="none" stroke="#fff" stroke-width="16"/><line x1="430" y1="80" x2="430" y2="540" stroke="#fff" stroke-width="12"/>`;
  // полка и растение
  b += `<rect x="860" y="200" width="250" height="14" fill="#b38b67"/>`;
  b += [880, 915, 945, 990].map((x, i) => `<rect x="${x}" y="${130 + (i % 2) * 10}" width="${26 + (i % 3) * 6}" height="${70 - (i % 2) * 10}" fill="${[C.teal, C.warm, C.navy2, "#d65a4a"][i]}"/>`).join("");
  b += `<circle cx="1070" cy="170" r="26" fill="#5d9550"/><rect x="1056" y="180" width="28" height="22" fill="#d0a77e"/>`;
  b += `<text x="860" y="300" font-family="Arial" font-weight="bold" font-size="20" fill="${C.navy}">ЖОСПАР 2026</text>`;
  b += `<rect x="860" y="320" width="250" height="150" rx="8" fill="#fff" stroke="#cfd8e3" stroke-width="3"/>`;
  b += `<polyline points="880,440 930,410 980,425 1030,370 1090,345" stroke="${C.teal}" stroke-width="6" fill="none"/>`;
  // пол и стол
  b += `<rect x="0" y="640" width="${W}" height="${H - 640}" fill="#c9b49b"/>`;
  b += `<rect x="300" y="560" width="760" height="26" rx="6" fill="#8a6a4f"/><rect x="330" y="586" width="20" height="230" fill="#6f553f"/><rect x="1010" y="586" width="20" height="230" fill="#6f553f"/>`;
  // монитор с диаграммой
  b += `<rect x="640" y="340" width="320" height="200" rx="10" fill="#1d2633"/><rect x="654" y="354" width="292" height="172" rx="4" fill="#f7fafc"/>`;
  b += [0, 1, 2, 3, 4].map((i) => `<rect x="${680 + i * 52}" y="${500 - [60, 95, 75, 125, 140][i]}" width="32" height="${[60, 95, 75, 125, 140][i]}" fill="${i === 4 ? C.warm : C.teal}"/>`).join("");
  b += `<rect x="785" y="540" width="30" height="22" fill="#333"/><rect x="740" y="556" width="120" height="8" rx="4" fill="#333"/>`;
  b += `<rect x="460" y="546" width="140" height="10" rx="3" fill="#9aa7b6"/>`;
  b += `<rect x="960" y="510" width="34" height="48" rx="6" fill="#fff"/><path d="M994 522 q16 4 0 20" stroke="#fff" stroke-width="6" fill="none"/>`;
  // кресло и специалист
  b += `<rect x="350" y="470" width="30" height="200" rx="14" fill="#2b3a4f"/><rect x="340" y="660" width="150" height="20" rx="8" fill="#2b3a4f"/><rect x="408" y="680" width="12" height="120" fill="#555"/><rect x="360" y="800" width="110" height="10" rx="5" fill="#555"/>`;
  b += seated(410, 660, 300, { shirt: "#f5f7fa", pants: C.navy, skin: C.skin[1], laptop: 0 });
  b += `<rect x="396" y="474" width="28" height="80" fill="${C.navy2}" opacity=".9"/>`; // галстук/жилет
  return svg(W, H, defs, b);
};

/* ---------- ai5: Астана мен Алматы панорамасы ---------- */
scenes.ai5 = () => {
  const W = 1200, H = 900, r = rng(61);
  const defs = lin("sky", [[0, "#0b2545"], [0.55, "#3d5a85"], [0.8, "#e89b62"], [1, "#f6c98a"]]) +
    lin("water", [[0, "#1b3a5e"], [1, "#0b2545"]]);
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>${stars(W, 300, 70, r)}`;
  b += `<circle cx="940" cy="150" r="34" fill="#fdf3e4" opacity=".9"/>`;
  // горы Алатау справа (Алматы)
  b += mountains(560, 1260, 600, 5, "#5a6f8f", "#eef3f8", r);
  b += mountains(620, 1240, 610, 6, "#43597a", null, r);
  b += tvTower(1040, 560, 0.55, "#ffcf7a");
  b += `<g>${skyline(700, 1200, 620, r, { colors: ["#1c3a63", "#23426e"], minH: 60, maxH: 180, winP: 0.55 })}</g>`;
  // Астана слева
  b += `<g>${skyline(0, 640, 620, r, { colors: ["#16325a", "#1c3a63", "#24497a"], minH: 120, maxH: 330, winP: 0.55 })}</g>`;
  b += bayterek(330, 620, 1.15);
  b += khanShatyr(520, 620, 1, "#8fb8c9");
  b += `<path d="M120 620 v-90 a40 40 0 0 1 80 0 v90 Z" fill="#dfe8ef"/><circle cx="160" cy="512" r="40" fill="#4f9fd6"/><rect x="157" y="452" width="6" height="22" fill="#f6b73c"/>`;
  // река с отражениями
  b += `<rect x="0" y="620" width="${W}" height="${H - 620}" fill="url(#water)"/>`;
  b += Array.from({ length: 60 }, () => { const x = r() * W, y = 640 + r() * 240; return `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${(10 + r() * 50).toFixed(0)}" height="3" fill="#ffd98a" opacity="${(0.15 + r() * 0.35).toFixed(2)}"/>`; }).join("");
  b += `<rect x="300" y="640" width="60" height="200" fill="#f6b73c" opacity=".12"/>`;
  b += `<path d="M0 ${H - 60} Q600 ${H - 110} ${W} ${H - 60} V${H} H0 Z" fill="#081a31"/>`;
  b += Array.from({ length: 14 }, (_, i) => `<circle cx="${40 + i * 85}" cy="${H - 70 - Math.sin(i / 2) * 18}" r="5" fill="#ffd98a"/><rect x="${38 + i * 85}" y="${H - 66 - Math.sin(i / 2) * 18}" width="4" height="40" fill="#0b2545"/>`).join("");
  return svg(W, H, defs, b);
};

/* ---------- ai6: туған ауылға оралу ---------- */
scenes.ai6 = () => {
  const W = 1200, H = 900, r = rng(71);
  const defs = lin("sky", [[0, "#f2a36b"], [0.5, "#f8c78f"], [1, "#fde8c4"]]) + rad("sun", [[0, "#fff3d1"], [0.5, "#ffd38a", 0.6], [1, "#ffd38a", 0]]);
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  b += `<circle cx="900" cy="470" r="260" fill="url(#sun)"/><circle cx="900" cy="470" r="80" fill="#fff0c9"/>`;
  b += birds([[300, 180, 1.3], [340, 200, 1], [380, 170, 1.1], [980, 220, 1]], "#7a4a2a");
  b += hills(W, H, 520, 30, 2, 0.8, "#c99a63", 0.7);
  b += hills(W, H, 600, 20, 1.5, 2, "#b5894f");
  // дом родителей, ворота, тополя
  b += [120, 210, 990, 1080].map((x) => poplar(x, 640, 210, "#5b7a3a")).join("");
  b += house(250, 640, 260, 170, "#fdf3e4", "#2f6f9f", true);
  b += `<g stroke="#8a5a36" stroke-width="6">${Array.from({ length: 10 }, (_, i) => `<line x1="${540 + i * 26}" y1="${640}" x2="${540 + i * 26}" y2="${590}"/>`).join("")}<line x1="530" y1="605" x2="800" y2="605"/><line x1="530" y1="625" x2="800" y2="625"/></g>`;
  b += `<rect x="806" y="560" width="14" height="90" fill="#8a5a36"/><rect x="900" y="560" width="14" height="90" fill="#8a5a36"/><path d="M800 560 Q860 520 920 560" stroke="#8a5a36" stroke-width="10" fill="none"/>`;
  // тропинка
  b += `<path d="M560 ${H} Q620 760 860 650 L880 650 Q700 780 760 ${H} Z" fill="#e3c28f"/>`;
  b += `<rect x="0" y="640" width="${W}" height="10" fill="#9b7744" opacity=".3"/>`;
  // родители у ворот
  b += person(850, 700, 200, { shirt: "#8d4a2f", pants: "#3b3b3b", skin: C.skin[2], hair: "#9a9a9a", wave: 1 });
  b += person(930, 705, 185, { shirt: "#c0392b", pants: "#5a3a5a", long: 1, skin: C.skin[2], hair: "#e8e1d6", scarf: "#f4f1ea" });
  // юноша возвращается с чемоданом
  b += person(560, 860, 270, { shirt: C.teal, pants: C.navy, suitcase: C.navy2, skin: C.skin[1], dir: 1, walk: 1, backpack: C.warm });
  return svg(W, H, defs, b);
};

/* ---------- Постер видео (1280×720) ---------- */
scenes.poster = () => {
  const W = 1280, H = 720, r = rng(81);
  const defs = lin("sky", [[0, "#0b2545"], [0.7, "#13315c"], [1, "#0e7f78"]]) + rad("glow", [[0, "#f4a259", 0.8], [1, "#f4a259", 0]]);
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>${stars(W, 300, 80, r)}`;
  b += `<circle cx="980" cy="470" r="260" fill="url(#glow)"/>`;
  b += `<g opacity=".95">${skyline(760, 1240, 500, r, { colors: ["#1c3a63", "#24497a"], minH: 80, maxH: 240, winP: 0.55 })}${bayterek(980, 500, 0.75)}</g>`;
  b += hills(W, H, 520, 18, 2.5, 0.2, "#173a4a");
  b += hills(W, H, 600, 26, 1.5, 1.4, "#0f2b36");
  b += `<path d="M640 ${H} C 760 640, 920 560, 975 505 L990 505 C 960 560, 860 650, 880 ${H} Z" fill="#2a3a4e"/>`;
  b += person(800, 670, 120, { shirt: C.teal, backpack: C.warm, walk: 1, skin: C.skin[1] });
  b += `<text x="80" y="270" font-family="Arial" font-weight="bold" font-size="64" fill="#fff">Жастар неге</text>`;
  b += `<text x="80" y="345" font-family="Arial" font-weight="bold" font-size="64" fill="${C.warm}">көшеді?</text>`;
  b += `<text x="82" y="405" font-family="Arial" font-size="26" fill="#cfe0ef">Қазақстан өңірлері арасындағы жастардың көші-қоны</text>`;
  b += `<circle cx="140" cy="500" r="46" fill="${C.warm}"/><path d="M128 478 L162 500 L128 522 Z" fill="${C.navy}"/>`;
  return svg(W, H, defs, b);
};

/* ---------- Запись файлов ---------- */
for (const [name, fn] of Object.entries(scenes)) {
  writeFileSync(join(OUT, `${name}.svg`), fn());
  console.log("svg:", name);
}
