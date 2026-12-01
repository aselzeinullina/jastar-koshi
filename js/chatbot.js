/* =========================================================
   chatbot.js — «Көші-бот», чат-бот на всех страницах
   • база вопрос-ответ в data/bot.json
   • поиск по ключевым словам с учётом форм слова:
     ключ хранится как основа (например «көш»), и он совпадает
     с «көшу», «көшеді», «көшіп» и т.д.
   • ответ по умолчанию, 4 кнопки быстрых вопросов,
     анимация «бот жазып жатыр...»
   ========================================================= */
(function () {
  let base = null; // сюда загрузится содержимое bot.json

  const ICON_CHAT =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
  const ICON_SEND =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 20l18-8L3 4v6l12 2-12 2z"/></svg>';

  // Ответ на случай, если bot.json не загрузился (например, сайт открыт как file://)
  const OFFLINE = {
    fallback:
      "Кешіріңіз, сұрақ-жауап базасы жүктелмеді. Сайтты жергілікті сервер арқылы ашып көріңіз (README файлын қараңыз).",
    greeting: "Сәлеметсіз бе! Мен — Көші-бот.",
    quick: [],
    items: [],
  };

  /* --- Нормализация текста: нижний регистр, без знаков препинания --- */
  function normalize(text) {
    return text
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^a-zа-яәғқңөұүһі0-9\s-]/gi, " ")
      .split(/\s+/)
      .filter(Boolean);
  }

  /* --- Поиск лучшего ответа ---
     Для каждой записи считаем, сколько её ключевых основ встречается
     в начале слов пользователя. Побеждает запись с наибольшим счётом. */
  function findAnswer(question) {
    const words = normalize(question);
    let best = null;
    let bestScore = 0;
    base.items.forEach((item) => {
      let score = 0;
      item.keywords.forEach((stem) => {
        const s = stem.toLowerCase();
        // основа из нескольких слов («дипломмен ауылға») — ищем как фразу
        if (s.includes(" ")) {
          if (words.join(" ").includes(s)) score += 2;
        } else if (words.some((w) => w.startsWith(s))) {
          score += s.length >= 5 ? 1.5 : 1; // длинная основа — более точный признак
        }
      });
      if (score > bestScore) { bestScore = score; best = item; }
    });
    return bestScore >= 1 ? best.a : base.fallback;
  }

  /* --- Построение окна чата --- */
  function build() {
    const toggle = document.createElement("button");
    toggle.className = "bot-toggle";
    toggle.type = "button";
    toggle.setAttribute("aria-label", "Көші-ботпен сөйлесу");
    toggle.setAttribute("aria-expanded", "false");
    toggle.innerHTML = ICON_CHAT;

    const win = document.createElement("section");
    win.className = "bot-window";
    win.setAttribute("aria-label", "Көші-бот чаты");
    win.innerHTML =
      '<div class="bot-head"><div class="bot-avatar">К</div><div><b>Көші-бот</b><small>Көші-қон туралы көмекші</small></div>' +
      '<button class="bot-close" type="button" aria-label="Чатты жабу">×</button></div>' +
      '<div class="bot-body" aria-live="polite"></div>' +
      '<div class="bot-quick"></div>' +
      '<form class="bot-input"><label class="sr-only" for="bot-text">Сұрағыңыз</label>' +
      '<input id="bot-text" type="text" autocomplete="off" placeholder="Мысалы: Жастар неге көшеді?…">' +
      '<button type="submit" aria-label="Жіберу">' + ICON_SEND + "</button></form>";

    document.body.append(toggle, win);

    const body = win.querySelector(".bot-body");
    const quick = win.querySelector(".bot-quick");
    const form = win.querySelector("form");
    const input = win.querySelector("input");
    let greeted = false;

    // Добавить сообщение в окно
    function addMsg(text, who) {
      const div = document.createElement("div");
      div.className = "msg " + who;
      div.textContent = text;
      body.appendChild(div);
      body.scrollTop = body.scrollHeight;
      return div;
    }

    // Ответ бота с анимацией «жазып жатыр...»
    function botReply(text) {
      const typing = document.createElement("div");
      typing.className = "msg bot typing";
      typing.innerHTML = 'Бот жазып жатыр<span class="dots"><i></i><i></i><i></i></span>';
      body.appendChild(typing);
      body.scrollTop = body.scrollHeight;
      // задержка зависит от длины ответа (но не больше 1.6 с)
      const delay = Math.min(500 + text.length * 6, 1600);
      setTimeout(() => { typing.remove(); addMsg(text, "bot"); }, delay);
    }

    function ask(question) {
      if (!question.trim()) return;
      addMsg(question, "user");
      botReply(base ? findAnswer(question) : OFFLINE.fallback);
    }

    function open(state) {
      win.classList.toggle("open", state);
      toggle.setAttribute("aria-expanded", String(state));
      if (state) {
        if (!greeted) { greeted = true; botReply((base || OFFLINE).greeting); }
        setTimeout(() => input.focus(), 50);
      }
    }

    toggle.addEventListener("click", () => open(!win.classList.contains("open")));
    win.querySelector(".bot-close").addEventListener("click", () => { open(false); toggle.focus(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && win.classList.contains("open")) open(false); });
    form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); input.value = ""; });

    // 4 кнопки быстрых вопросов
    function renderQuick() {
      quick.innerHTML = "";
      (base || OFFLINE).quick.forEach((q) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = q;
        b.addEventListener("click", () => ask(q));
        quick.appendChild(b);
      });
    }

    // Загружаем базу знаний
    fetch("data/bot.json")
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((data) => { base = data; renderQuick(); })
      .catch(() => { base = null; renderQuick(); });
  }

  document.addEventListener("DOMContentLoaded", build);
})();
