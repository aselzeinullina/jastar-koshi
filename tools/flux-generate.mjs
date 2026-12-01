// Генерация изображений через публичный Space FLUX.1-schnell (Gradio API, без ключа)
// Запуск: HF_TOKEN=<ваш токен> node tools/flux-generate.mjs [ai3,ai4,...]
// Токен читается только из переменной окружения и никуда не сохраняется.
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const AUTH = process.env.HF_TOKEN ? { Authorization: `Bearer ${process.env.HF_TOKEN}` } : {};
const BASE = "https://black-forest-labs-flux-1-schnell.hf.space/gradio_api";
const out = join(dirname(fileURLToPath(import.meta.url)), "flux-out"); mkdirSync(out, { recursive: true });
const only = process.argv[2] ? process.argv[2].split(",") : null;
const STYLE = ", cinematic photography, soft golden natural light, rich detail, color grading with deep blue, teal and warm orange tones, no text, no letters, no watermark";
const JOBS = [
  ["ai1", 1152, 864, 202, "young Kazakh students with suitcases and backpacks on a railway station platform in Kazakhstan, modern passenger train beside the platform, morning light, departure mood"],
  ["ai2", 1152, 864, 303, "a young Kazakh man with a backpack standing at a fork of a road, on the left a quiet Kazakh village with small houses, a white yurt and poplar trees, on the right a modern city with glass skyscrapers in the distance, view from behind"],
  ["ai3", 1152, 864, 404, "Kazakh university students sitting and talking on the wide stone steps of a grand classical university building with columns, laptops and books, green trees, sunny day"],
  ["ai4", 1152, 864, 505, "young Kazakh professional woman working on a laptop at a desk in a modern bright office, large window with a city skyline view, charts on a monitor"],
  ["ai5", 1152, 864, 606, "panorama of Astana city at dusk, golden Bayterek tower with a golden sphere on top, futuristic skyscrapers, Ishim river with city light reflections, twilight blue sky"],
  ["ai6", 1152, 864, 707, "young Kazakh man with a suitcase walking toward a small village house at sunset, his elderly parents waiting at a wooden gate and greeting him, steppe and poplar trees, warm emotional moment"],
  ["poster", 1344, 768, 808, "lonely young traveler with a backpack walking on an empty road through the Kazakh steppe at blue hour toward a glowing city on the horizon, stars appearing in the sky, wide shot"],
];

async function gen([name, w, h, seed, prompt]) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const r = await fetch(`${BASE}/call/infer`, { method: "POST", headers: { "Content-Type": "application/json", ...AUTH },
        body: JSON.stringify({ data: [prompt + STYLE, seed, false, w, h, 4] }) });
      const { event_id } = await r.json();
      const s = await (await fetch(`${BASE}/call/infer/${event_id}`, { headers: AUTH })).text();
      const m = s.match(/event: complete\ndata: (.*)/);
      if (!m) throw new Error(s.slice(0, 200));
      const url = JSON.parse(m[1])[0].url;
      const img = Buffer.from(await (await fetch(url)).arrayBuffer());
      writeFileSync(join(out, `${name}.webp`), img);
      console.log(`${name} ok ${img.length}B`);
      return;
    } catch (e) {
      console.log(`${name} attempt ${attempt} failed: ${e.message}`);
      await new Promise((res) => setTimeout(res, 15000));
    }
  }
}
for (const j of JOBS) if (!only || only.includes(j[0])) await gen(j);
