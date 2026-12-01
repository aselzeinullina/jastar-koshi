// =========================================================
// horde-generate.mjs — генерация изображений через AI Horde
// (aihorde.net — открытая распределённая сеть Stable Diffusion,
// анонимный доступ без регистрации: публичный ключ "0000000000").
// Модель: Juggernaut XL (SDXL). Результат: tools/horde-out/*.webp
// Запуск: node tools/horde-generate.mjs [ai3,ai4,...]
// =========================================================
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://aihorde.net/api/v2";
const HEAD = { "Content-Type": "application/json", apikey: "0000000000", "Client-Agent": "jastar-koshi-student-site:1.0:anonymous" };
const OUT = join(dirname(fileURLToPath(import.meta.url)), "horde-out");
mkdirSync(OUT, { recursive: true });

const STYLE = ", cinematic photography, soft golden natural light, rich detail, color grading with deep blue, teal and warm orange tones";
const NEG = "text, letters, watermark, logo, signature, deformed, distorted face, extra limbs, blurry, lowres, cartoon";
const JOBS = [
  ["ai3", 1152, 832, "Kazakh university students sitting and talking on the wide stone steps of a grand classical university building with columns, laptops and books, green trees, sunny day"],
  ["ai4", 1152, 832, "young Kazakh professional woman working on a laptop at a desk in a modern bright office, large window with a city skyline view, charts on a monitor"],
  ["ai5", 1152, 832, "panorama of Astana city at dusk, golden Bayterek tower with a golden sphere on top, futuristic skyscrapers, Ishim river with city light reflections, twilight blue sky"],
  ["ai6", 1152, 832, "young Kazakh man with a suitcase walking toward a small village house at sunset, his elderly parents waiting at a wooden gate and greeting him, steppe and poplar trees, warm emotional moment"],
  ["home", 1152, 832, "young Kazakh woman with a suitcase sitting on a bench at a small bus station in a steppe town, looking at a distant road, thoughtful, deciding whether to move to the big city, late afternoon"],
  ["poster", 1280, 704, "lonely young traveler with a backpack walking on an empty road through the Kazakh steppe at blue hour toward a glowing city on the horizon, stars appearing in the sky, wide shot"],
];
const only = process.argv[2] ? process.argv[2].split(",") : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run([name, width, height, prompt]) {
  const body = {
    prompt: `${prompt}${STYLE} ### ${NEG}`,   // после ### — негативный промпт
    params: { width, height, steps: 30, cfg_scale: 6, sampler_name: "k_dpmpp_2m", karras: true, n: 1 },
    models: ["Juggernaut XL", "AlbedoBase XL (SDXL)"],
    nsfw: false, censor_nsfw: true, r2: true, shared: false,
  };
  const sub = await (await fetch(`${API}/generate/async`, { method: "POST", headers: HEAD, body: JSON.stringify(body) })).json();
  if (!sub.id) { console.log(`${name} submit failed: ${JSON.stringify(sub).slice(0, 200)}`); return; }
  console.log(`${name} queued ${sub.id}`);
  for (let i = 0; i < 120; i++) {
    await sleep(8000);
    const chk = await (await fetch(`${API}/generate/check/${sub.id}`, { headers: HEAD })).json();
    if (chk.done) break;
    if (chk.faulted) { console.log(`${name} faulted`); return; }
    if (i % 4 === 0) console.log(`${name} wait: queue ${chk.queue_position} eta ${chk.wait_time}s`);
  }
  const st = await (await fetch(`${API}/generate/status/${sub.id}`, { headers: HEAD })).json();
  const g = st.generations && st.generations[0];
  if (!g || g.censored) { console.log(`${name} no image (censored=${g && g.censored})`); return; }
  const img = Buffer.from(await (await fetch(g.img)).arrayBuffer());
  writeFileSync(join(OUT, `${name}.webp`), img);
  console.log(`${name} ok ${img.length}B model=${g.model} seed=${g.seed}`);
}

await Promise.all(JOBS.filter((j) => !only || only.includes(j[0])).map((j, k) => sleep(k * 1500).then(() => run(j))));
