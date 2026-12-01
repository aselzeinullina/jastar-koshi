/* =========================================================
   main.js — общий скрипт для всех страниц
   1) бургер-меню  2) подсветка активной страницы
   3) анимация появления при прокрутке
   4) заглушки для отсутствующих картинок/видео
   5) кнопка «Жоғарыға»
   ========================================================= */

// Иконка-заглушка (картинка), используется, когда файла нет
const PLACEHOLDER_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">' +
  '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.8"/>' +
  '<path d="M21 16l-5-5-9 9"/></svg>';

/* Создаёт блок-заглушку с подписью (вместо «битой» картинки) */
function makePlaceholder(text) {
  const div = document.createElement("div");
  div.className = "placeholder";
  div.setAttribute("role", "img");
  div.setAttribute("aria-label", text);
  div.innerHTML = "<div>" + PLACEHOLDER_ICON + text + "</div>";
  return div;
}

document.addEventListener("DOMContentLoaded", () => {
  /* ---------- 1. Бургер-меню на телефоне ---------- */
  const burger = document.querySelector(".burger");
  const nav = document.querySelector(".nav");
  if (burger && nav) {
    burger.addEventListener("click", () => {
      const open = burger.getAttribute("aria-expanded") === "true";
      burger.setAttribute("aria-expanded", String(!open));
      burger.setAttribute("aria-label", open ? "Мәзірді ашу" : "Мәзірді жабу");
      nav.classList.toggle("open", !open);
      document.body.style.overflow = open ? "" : "hidden"; // блокируем прокрутку под меню
    });
    // Закрываем меню по клику на ссылку и по клавише Esc
    nav.querySelectorAll("a").forEach((a) =>
      a.addEventListener("click", () => {
        burger.setAttribute("aria-expanded", "false");
        nav.classList.remove("open");
        document.body.style.overflow = "";
      })
    );
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("open")) burger.click();
    });
  }

  /* ---------- 2. Активная страница в меню ----------
     Класс active уже стоит в HTML, но на всякий случай
     проверяем ещё и по адресу страницы. */
  const current = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".nav a").forEach((a) => {
    if (a.getAttribute("href") === current) {
      a.classList.add("active");
      a.setAttribute("aria-current", "page");
    }
  });

  /* ---------- 3. Появление блоков при прокрутке ---------- */
  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            io.unobserve(entry.target); // анимируем только один раз
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("visible"));
  }

  /* ---------- 4. Заглушки для отсутствующих файлов ---------- */
  // 4а. Картинки с атрибутом data-fallback
  document.querySelectorAll("img[data-fallback]").forEach((img) => {
    const replace = () => {
      if (img.dataset.replaced) return;
      img.dataset.replaced = "1";
      img.replaceWith(makePlaceholder(img.dataset.fallback));
    };
    img.addEventListener("error", replace);
    // если ошибка случилась ещё до запуска скрипта
    if (img.complete && img.naturalWidth === 0) replace();
  });

  // 4б. Фон hero: проверяем, существует ли hero.jpg
  const hero = document.querySelector(".hero");
  if (hero) {
    const test = new Image();
    test.onerror = () => hero.classList.add("no-img");
    test.src = "assets/img/hero.jpg";
  }

  /* ---------- 4в. Подсчёт слов в аналитическом тексте (about.html) ---------- */
  const article = document.querySelector("[data-wordcount]");
  if (article) {
    const clone = article.cloneNode(true);
    clone.querySelectorAll(".word-count, h2").forEach((n) => n.remove()); // без служебной строки
    const words = clone.textContent.split(/\s+/).filter((w) => /[a-zа-яәғқңөұүһі]/i.test(w));
    const out = article.querySelector("[data-words]");
    if (out) out.textContent = words.length;
  }

  /* ---------- 5. Кнопка «Жоғарыға» (плавная прокрутка) ---------- */
  document.querySelectorAll("[data-to-top]").forEach((btn) =>
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    })
  );
});
