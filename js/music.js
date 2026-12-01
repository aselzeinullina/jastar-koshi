/* =========================================================
   music.js — фоновая AI-музыка на всех страницах
   • НЕ запускается сама при первом визите
   • кнопка вкл/выкл + регулятор громкости
   • состояние (вкл/выкл, громкость, позиция трека) хранится
     в localStorage, поэтому сохраняется между страницами
   ========================================================= */
(function () {
  const KEY = "jk-music"; // ключ в localStorage
  const ICON_PLAY =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  const ICON_PAUSE =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';

  // Читаем сохранённое состояние (try/catch — если localStorage недоступен)
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* игнорируем */ }
  }

  const state = Object.assign({ on: false, volume: 0.4, time: 0 }, load());

  // Аудио-элемент создаём из JS, чтобы не дублировать его в каждом HTML
  const audio = new Audio("assets/audio/music.mp3");
  audio.loop = true;
  audio.preload = "metadata";
  audio.volume = state.volume;

  // Плавающая панель: кнопка + ползунок громкости
  const box = document.createElement("div");
  box.className = "music";
  box.innerHTML =
    '<button class="music-btn" type="button" aria-pressed="false" aria-label="Музыканы қосу" title="Музыканы қосу">' + ICON_PLAY + "</button>" +
    '<label class="sr-only" for="music-volume">Дыбыс деңгейі</label>' +
    '<input id="music-volume" type="range" min="0" max="1" step="0.05" value="' + state.volume + '" title="Дыбыс деңгейі">';
  const btn = box.querySelector(".music-btn");
  const vol = box.querySelector("input");

  // Обновляем вид кнопки
  function render(playing) {
    box.classList.toggle("playing", playing);
    btn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    btn.setAttribute("aria-pressed", String(playing));
    const label = playing ? "Музыканы өшіру" : "Музыканы қосу";
    btn.setAttribute("aria-label", label);
    btn.title = label;
  }

  function play() {
    return audio.play().then(() => {
      state.on = true; save(state); render(true);
    });
  }
  function pause() {
    audio.pause();
    state.on = false; state.time = audio.currentTime; save(state); render(false);
  }

  btn.addEventListener("click", () => {
    if (box.classList.contains("missing")) return;
    if (audio.paused) play().catch(() => {}); else pause();
  });

  vol.addEventListener("input", () => {
    audio.volume = Number(vol.value);
    state.volume = audio.volume; save(state);
  });

  // Если файла нет — аккуратно показываем это на кнопке
  audio.addEventListener("error", () => {
    box.classList.add("missing");
    render(false);
    btn.title = "music.mp3 файлы табылмады (assets/audio/)";
    btn.setAttribute("aria-label", btn.title);
    vol.disabled = true;
  });

  // Продолжаем трек с того же места на следующей странице
  audio.addEventListener("loadedmetadata", () => {
    if (state.time && state.time < audio.duration) audio.currentTime = state.time;
  });

  // Перед уходом со страницы запоминаем позицию трека
  window.addEventListener("pagehide", () => {
    if (!audio.paused) { state.time = audio.currentTime; save(state); }
  });

  document.addEventListener("DOMContentLoaded", () => {
    document.body.appendChild(box);
    render(false);
    // Музыка была включена на прошлой странице — пробуем продолжить.
    // Браузер может запретить автозапуск: тогда включаем при первом клике.
    if (state.on) {
      play().catch(() => {
        const resume = (e) => {
          if (e.target.closest && e.target.closest(".music")) return; // кнопка сама обработает
          if (state.on && audio.paused) play().catch(() => {});
        };
        document.addEventListener("pointerdown", resume, { once: true });
      });
    }
  });
})();
