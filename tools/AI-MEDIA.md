# AI-медиа сайта «Жастар көші»

Как получены изображения, музыка и видео. Этот файл нужен для защиты и отчёта.

## 1. Изображения: нейросети text-to-image (FLUX.1 и Stable Diffusion XL)

Использованы две бесплатные генеративные нейросети:

| Файлы | Модель | Где запускалась | Скрипт |
|---|---|---|---|
| `hero.jpg`, `ai1.jpg`, `ai2.jpg` | FLUX.1 [schnell] (Black Forest Labs), 4 шага | Hugging Face Space `black-forest-labs/FLUX.1-schnell` (Gradio API) | `tools/flux-generate.mjs` |
| `ai3.jpg`–`ai6.jpg`, `poster.jpg` | AlbedoBase XL (Stable Diffusion XL), 30 шагов, DPM++ 2M Karras, CFG 6 | AI Horde (aihorde.net) — открытая сеть GPU-волонтёров, анонимный доступ | `tools/horde-generate.mjs` |

Почему моделей две: бесплатная квота FLUX на Hugging Face закончилась после трёх картинок, поэтому остальные пять сгенерированы через AI Horde с теми же промптами.

- **Общий стиль**, который добавлялся к каждому промпту:
  `cinematic photography, soft golden natural light, rich detail, color grading with deep blue, teal and warm orange tones, no text, no letters, no watermark`

| Файл | Seed | Промпт (сцена) |

(Для AI Horde seed выбирал сервис: ai3 — 600841682, ai4 — 856399218, ai5 — 885478309, ai6 — 1869153908, poster — 3982349389. Негативный промпт: `text, letters, watermark, logo, signature, deformed, distorted face, extra limbs, blurry, lowres, cartoon`.)

| Файл | Seed (FLUX) | Промпт (сцена) |
|---|---|---|
| `hero.jpg` | 101 | young Kazakh men and women with backpacks walking on a winding steppe road at sunrise toward a distant modern skyline of Astana city with the Bayterek tower glowing on the horizon, wide landscape, view from behind |
| `ai1.jpg` | 202 | young Kazakh students with suitcases and backpacks on a railway station platform in Kazakhstan, modern passenger train beside the platform, morning light, departure mood |
| `ai2.jpg` | 303 | a young Kazakh man with a backpack standing at a fork of a road, on the left a quiet Kazakh village with small houses, a white yurt and poplar trees, on the right a modern city with glass skyscrapers in the distance, view from behind |
| `ai3.jpg` | 404 | Kazakh university students sitting and talking on the wide stone steps of a grand classical university building with columns, laptops and books, green trees, sunny day |
| `ai4.jpg` | 505 | young Kazakh professional woman working on a laptop at a desk in a modern bright office, large window with a city skyline view, charts on a monitor |
| `ai5.jpg` | 606 | panorama of Astana city at dusk, golden Bayterek tower with a golden sphere on top, futuristic skyscrapers, Ishim river with city light reflections, twilight blue sky |
| `ai6.jpg` | 707 | young Kazakh man with a suitcase walking toward a small village house at sunset, his elderly parents waiting at a wooden gate and greeting him, steppe and poplar trees, warm emotional moment |
| `poster.jpg` | 808 | lonely young traveler with a backpack walking on an empty road through the Kazakh steppe at blue hour toward a glowing city on the horizon, stars appearing in the sky, wide shot |

**Запасной вариант.** В `tools/drawn/` лежат векторные иллюстрации на те же сюжеты. Их нарисовал кодом AI-ассистент Claude (Anthropic): исходник `tools/generate-images.mjs`, рендер `tools/render-images.sh`.

## 2. Музыка: алгоритмическая AI-композиция

- **Файл:** `assets/audio/music.mp3`, около 100 секунд, зациклен на сайте.
- **Как сделан:** трек сочинил и синтезировал кодом AI-ассистент Claude — `tools/generate-music.mjs`, на чистом JavaScript, без сэмплов.
- **Музыкальная основа:**
  - лад — ре-минорная пентатоника (D F G A C), характерная для степной музыки;
  - «домбровый» щипок — алгоритм Карплуса–Стронга (физическая модель струны);
  - гармония Dm–B♭–F–C, мягкий фон, бас, лёгкий ритм, стерео-эхо.
- **Финальная обработка:** ffmpeg (плавное начало и конец, выравнивание громкости, MP3 160 кбит/с).
- На сайте музыка не запускается сама: пользователь включает её кнопкой и регулирует громкость.

## 3. Видео: анимированный ролик из AI-кадров

- **Файл:** `assets/video/video.mp4`, 1280×720, около 56 секунд, с музыкой.
- **Как сделан:** `tools/make-video.sh` (ffmpeg). Каждый AI-кадр показывается с плавным приближением или отдалением (эффект Кена Бёрнса), переходами через затемнение и казахскими подписями.
- **Сюжет:** вопрос «Жастар неге көшеді?» → вокзал → выбор «ауыл или қала» → білім → жұмыс → мегаполистер → туған жерге оралу → «Болашақ — өз қолыңда».
