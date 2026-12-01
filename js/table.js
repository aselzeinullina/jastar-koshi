/* =========================================================
   table.js — динамическая таблица регионов + диаграмма сальдо
   • данные из data/regions.json (изменения пользователя
     сохраняются в localStorage)
   • сортировка по клику на любой столбец (стрелка ▲/▼)
   • поиск по региону, фильтр «донор / қабылдаушы»
   • добавление, редактирование, удаление строк
   • подсветка сальдо: плюс — зелёный, минус — красный
   • столбчатая диаграмма Chart.js, обновляется вместе с таблицей
   Также создаёт глобальный объект RegionsStore — им пользуется agent.js
   ========================================================= */
(function () {
  const STORAGE_KEY = "jk-regions-v2"; // v2 — реальные данные (старые правки v1 не подгружаем)

  // Описание столбцов таблицы (optional: true — значение может отсутствовать)
  const COLUMNS = [
    { key: "name", label: "Өңір", type: "text" },
    { key: "center", label: "Орталығы", type: "text" },
    { key: "salary", label: "Орташа жалақы, ₸ (2026, II тоқс.)", type: "number" },
    { key: "students", label: "Студенттер, мың адам", type: "number" },
    { key: "universities", label: "ЖОО саны", type: "number" },
    { key: "rent", label: "1 бөлмелі пәтер, ₸/ай", type: "number", optional: true },
    { key: "saldo", label: "Көші-қон сальдосы (2024)", type: "number" },
    { key: "kind", label: "Түрі", type: "text" }, // вычисляемый столбец
  ];

  /* ---------- Хранилище данных (общее для таблицы и агента) ---------- */
  let rows = [];
  let original = [];
  let national = null; // средние по стране (зарплата и др.)
  const listeners = [];

  function saveLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(rows)); } catch (e) { /* нет доступа */ }
  }
  function notify() { listeners.forEach((fn) => fn(rows)); }

  // Загрузка: сначала из localStorage, иначе из JSON-файла
  const ready = fetch("data/regions.json")
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((json) => {
      original = json.regions;
      national = json.national || null;
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { saved = null; }
      rows = Array.isArray(saved) && saved.length ? saved : JSON.parse(JSON.stringify(original));
      return rows;
    });

  window.RegionsStore = {
    ready,                                   // Promise с данными
    all: () => rows,                         // текущие строки
    original: () => original,                // исходные данные из JSON
    national: () => national,                // показатели по стране
    onChange: (fn) => listeners.push(fn),    // подписка на изменения
  };

  /* ---------- Вспомогательные функции ---------- */
  const fmt = new Intl.NumberFormat("ru-RU"); // 520 000 — разделитель тысяч пробелом
  const kindOf = (r) => (r.saldo >= 0 ? "Қабылдаушы" : "Донор");
  const escapeHtml = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function cellValue(r, key) {
    return key === "kind" ? kindOf(r) : r[key];
  }

  function formatCell(r, key) {
    const v = r[key];
    if (key !== "kind" && (v === null || v === undefined || v === "")) return '<span class="muted" title="Дерек жоқ">—</span>';
    switch (key) {
      case "salary":
      case "rent": return fmt.format(v);
      case "students": return Number(v).toFixed(1);
      case "saldo": return (v > 0 ? "+" : v < 0 ? "−" : "") + fmt.format(Math.abs(v));
      case "kind":
        return r.saldo >= 0
          ? '<span class="tag tag-plus">Қабылдаушы</span>'
          : '<span class="tag tag-minus">Донор</span>';
      default: return escapeHtml(v);
    }
  }

  /* ---------- Состояние интерфейса ---------- */
  const state = { sortKey: "saldo", sortDir: "desc", search: "", filter: "all", editing: null };
  let chart = null;

  document.addEventListener("DOMContentLoaded", () => {
    const table = document.getElementById("regions-table");
    if (!table) return; // скрипт подключён только на data.html, но проверяем
    const thead = table.querySelector("thead");
    const tbody = table.querySelector("tbody");
    const countEl = document.getElementById("row-count");

    /* --- Шапка таблицы с кнопками сортировки --- */
    function renderHead() {
      const ths = COLUMNS.map((c) => {
        const sorted = state.sortKey === c.key;
        const arrow = sorted ? (state.sortDir === "asc" ? "▲" : "▼") : "↕";
        const aria = sorted ? (state.sortDir === "asc" ? "ascending" : "descending") : "none";
        return `<th scope="col" class="${sorted ? "sorted" : ""}" aria-sort="${aria}">
          <button type="button" data-sort="${c.key}">${c.label}<span class="arrow" aria-hidden="true">${arrow}</span></button></th>`;
      }).join("");
      thead.innerHTML = `<tr>${ths}<th scope="col">Әрекет</th></tr>`;
    }

    /* --- Отбор строк: поиск + фильтр + сортировка --- */
    function visibleRows() {
      const q = state.search.trim().toLowerCase();
      let list = rows.filter((r) =>
        (!q || r.name.toLowerCase().includes(q) || String(r.center || "").toLowerCase().includes(q)) &&
        (state.filter === "all" ||
          (state.filter === "donor" && r.saldo < 0) ||
          (state.filter === "recipient" && r.saldo >= 0))
      );
      const col = COLUMNS.find((c) => c.key === state.sortKey);
      const dir = state.sortDir === "asc" ? 1 : -1;
      list.sort((a, b) => {
        const x = cellValue(a, col.key), y = cellValue(b, col.key);
        // строки без данных всегда в конце, при любом направлении сортировки
        if (x === null || x === undefined) return y === null || y === undefined ? 0 : 1;
        if (y === null || y === undefined) return -1;
        if (col.type === "number") return (x - y) * dir;
        return String(x).localeCompare(String(y), "kk") * dir; // сортировка по казахскому алфавиту
      });
      return list;
    }

    /* --- Отрисовка тела таблицы --- */
    function renderBody() {
      const list = visibleRows();
      countEl.textContent = `Көрсетілген: ${list.length} / ${rows.length}`;
      if (!list.length) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="${COLUMNS.length + 1}">Сұранысқа сәйкес өңір табылмады.</td></tr>`;
        return;
      }
      tbody.innerHTML = list.map((r) => {
        // Режим редактирования строки: вместо текста — поля ввода
        if (state.editing === r.id) {
          const inputs = COLUMNS.map((c) => {
            if (c.key === "kind") return `<td>${formatCell(r, "kind")}</td>`;
            const t = c.type === "number" ? 'type="number" step="any"' : 'type="text"';
            return `<td><input ${t} data-field="${c.key}" value="${escapeHtml(r[c.key] ?? "")}" aria-label="${c.label}"></td>`;
          }).join("");
          return `<tr data-id="${r.id}">${inputs}<td><div class="row-actions">
            <button class="btn btn-teal btn-sm" type="button" data-action="save">Сақтау</button>
            <button class="btn btn-outline btn-sm" type="button" data-action="cancel">Болдырмау</button></div></td></tr>`;
        }
        const cells = COLUMNS.map((c) => {
          let cls = c.type === "number" ? "num" : "";
          if (c.key === "saldo") cls += r.saldo >= 0 ? " saldo-plus" : " saldo-minus";
          return `<td class="${cls}">${formatCell(r, c.key)}</td>`;
        }).join("");
        return `<tr data-id="${r.id}">${cells}<td><div class="row-actions">
          <button class="btn btn-outline btn-sm" type="button" data-action="edit" aria-label="${escapeHtml(r.name)} — өңдеу">Өңдеу</button>
          <button class="btn btn-danger btn-sm" type="button" data-action="delete" aria-label="${escapeHtml(r.name)} — өшіру">Өшіру</button></div></td></tr>`;
      }).join("");
    }

    /* --- Диаграмма Chart.js по сальдо --- */
    function renderChart() {
      const canvas = document.getElementById("saldo-chart");
      if (typeof Chart === "undefined") {
        // CDN недоступен — показываем заглушку вместо пустого места
        canvas.parentElement.innerHTML = '<div class="placeholder">Диаграмма кітапханасы (Chart.js) жүктелмеді. Интернет байланысын тексеріңіз.</div>';
        return;
      }
      const list = visibleRows().slice().sort((a, b) => b.saldo - a.saldo);
      const labels = list.map((r) => r.name.replace(" облысы", " обл.").replace(" қаласы", ""));
      const data = list.map((r) => r.saldo);
      const colors = data.map((v) => (v >= 0 ? "#1a8f4c" : "#c8372d"));
      const horizontal = window.innerWidth < 700; // на телефоне — горизонтальные столбцы

      if (chart && chart.options.indexAxis !== (horizontal ? "y" : "x")) { chart.destroy(); chart = null; }
      if (chart) {
        chart.data.labels = labels;
        chart.data.datasets[0].data = data;
        chart.data.datasets[0].backgroundColor = colors;
        chart.update();
        return;
      }
      chart = new Chart(canvas, {
        type: "bar",
        data: { labels, datasets: [{ label: "Сальдо, адам", data, backgroundColor: colors, borderRadius: 4 }] },
        options: {
          indexAxis: horizontal ? "y" : "x",
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: (ctx) => " Сальдо: " + fmt.format(ctx.parsed[horizontal ? "x" : "y"]) + " адам" } },
          },
          scales: {
            x: { ticks: { autoSkip: false, maxRotation: horizontal ? 0 : 60, font: { size: 11 } }, grid: { display: horizontal } },
            y: { ticks: { autoSkip: false, font: { size: 11 } }, grid: { display: !horizontal } },
          },
        },
      });
    }

    function renderAll() { renderHead(); renderBody(); renderChart(); syncUrl(); }

    /* --- Состояние таблицы в адресе страницы (?q=...&f=...&sort=...&dir=...) ---
       Можно скопировать ссылку и открыть таблицу уже отфильтрованной. */
    function syncUrl() {
      const p = new URLSearchParams(location.search);
      const set = (k, v, def) => (v && v !== def ? p.set(k, v) : p.delete(k));
      set("q", state.search.trim(), "");
      set("f", state.filter, "all");
      set("sort", state.sortKey, "saldo");
      set("dir", state.sortDir, "desc");
      const qs = p.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    }
    (function readUrl() {
      const p = new URLSearchParams(location.search);
      if (p.get("q")) state.search = p.get("q");
      if (["all", "donor", "recipient"].includes(p.get("f"))) state.filter = p.get("f");
      if (COLUMNS.some((c) => c.key === p.get("sort"))) state.sortKey = p.get("sort");
      if (["asc", "desc"].includes(p.get("dir"))) state.sortDir = p.get("dir");
      document.getElementById("search").value = state.search;
      document.getElementById("filter").value = state.filter;
    })();

    /* --- Обработчики событий --- */
    // Сортировка: клик по заголовку
    thead.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-sort]");
      if (!btn) return;
      const key = btn.dataset.sort;
      if (state.sortKey === key) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      else { state.sortKey = key; state.sortDir = "asc"; }
      renderAll();
      thead.querySelector(`[data-sort="${key}"]`).focus(); // фокус остаётся на кнопке
    });

    // Поиск и фильтр
    document.getElementById("search").addEventListener("input", (e) => { state.search = e.target.value; renderBody(); renderChart(); syncUrl(); });
    document.getElementById("filter").addEventListener("change", (e) => { state.filter = e.target.value; renderBody(); renderChart(); syncUrl(); });

    // Кнопки в строках: редактировать / сохранить / отмена / удалить
    tbody.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const tr = btn.closest("tr");
      const id = tr.dataset.id;
      const row = rows.find((r) => r.id === id);
      const action = btn.dataset.action;

      if (action === "edit") { state.editing = id; renderBody(); tbody.querySelector(`tr[data-id="${id}"] input`)?.focus(); } // строка перерисована — ищем заново
      if (action === "cancel") { state.editing = null; renderBody(); }
      if (action === "save") {
        const updated = { ...row };
        let ok = true;
        tr.querySelectorAll("input[data-field]").forEach((inp) => {
          const col = COLUMNS.find((c) => c.key === inp.dataset.field);
          if (col.type === "number") {
            if (col.optional && inp.value === "") { updated[col.key] = null; return; } // «дерек жоқ»
            if (inp.value === "" || isNaN(Number(inp.value))) { ok = false; inp.setAttribute("aria-invalid", "true"); }
            updated[col.key] = Number(inp.value);
          } else updated[col.key] = inp.value.trim();
        });
        if (!updated.name) ok = false;
        if (!ok) return; // некорректные поля подсвечены
        Object.assign(row, updated);
        state.editing = null;
        saveLocal(); renderAll(); notify();
      }
      if (action === "delete") {
        if (!confirm(`«${row.name}» жолын өшіресіз бе?`)) return;
        rows = rows.filter((r) => r.id !== id);
        saveLocal(); renderAll(); notify();
      }
    });

    // Сохранение по Enter, отмена по Esc в режиме редактирования
    tbody.addEventListener("keydown", (e) => {
      if (!state.editing) return;
      if (e.key === "Enter") { e.preventDefault(); tbody.querySelector('[data-action="save"]')?.click(); }
      if (e.key === "Escape") { state.editing = null; renderBody(); }
    });

    // Добавление новой строки
    document.getElementById("add-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      rows.push({
        id: "custom-" + Date.now(),
        name: f.get("name").trim(),
        center: f.get("center").trim() || "—",
        salary: Number(f.get("salary")),
        students: Number(f.get("students")),
        universities: Number(f.get("universities")),
        rent: f.get("rent") === "" ? null : Number(f.get("rent")),
        saldo: Number(f.get("saldo")),
      });
      e.target.reset();
      saveLocal(); renderAll(); notify();
    });

    // Сброс к исходным данным из regions.json
    document.getElementById("reset-data").addEventListener("click", () => {
      if (!confirm("Барлық өзгерістер өшіріліп, бастапқы деректер қайтарылады. Жалғастырасыз ба?")) return;
      rows = JSON.parse(JSON.stringify(original));
      try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* ничего */ }
      state.editing = null;
      renderAll(); notify();
    });

    // Перестраиваем диаграмму при смене ориентации/ширины экрана
    let resizeTimer;
    window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(renderChart, 250); });

    /* --- Старт --- */
    renderHead();
    tbody.innerHTML = `<tr class="empty-row"><td colspan="${COLUMNS.length + 1}">Деректер жүктелуде…</td></tr>`;
    ready.then(renderAll).catch(() => {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="${COLUMNS.length + 1}">data/regions.json файлы жүктелмеді. Сайтты жергілікті сервер арқылы ашыңыз (README қараңыз).</td></tr>`;
    });
  });
})();
