/* =========================================================
   agent.js — AI-агент «Көші-қон кеңесшісі»
   Как работает (простой «агент» на правилах, без внешнего ИИ):
   1) Получает данные регионов (из RegionsStore → data/regions.json).
   2) Подтягивает реальные показатели Казахстана из World Bank API
      (без ключа). При ошибке сети — сохранённые значения.
   3) Нормирует каждый показатель в шкалу 0..1 (min-max).
   4) Умножает на веса пользователя (ползунки) с поправкой на цель
      (оқу / жұмыс / екеуі де) и считает взвешенный рейтинг 0..100.
   5) Выдаёт ТОП-3 и генерирует объяснение на казахском;
      если свой регион в топе — предлагает вариант «қалу».
   ========================================================= */
(function () {
  /* ---------- World Bank API ---------- */
  const WB = {
    youth: { code: "SL.UEM.1524.ZS", fallback: 3.8, fallbackYear: "2023" },  // сохранённые значения (шамамен)
    urban: { code: "SP.URB.TOTL.IN.ZS", fallback: 58.0, fallbackYear: "2023" },
  };
  const WB_CACHE = "jk-worldbank";
  const wbValues = { youth: null, urban: null }; // заполняется после загрузки

  // Запрос одного индикатора; берём последнее непустое значение за 5 лет
  function fetchIndicator(code) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000); // не ждём дольше 7 секунд
    const url = `https://api.worldbank.org/v2/country/KAZ/indicator/${code}?format=json&mrv=5`;
    return fetch(url, { signal: ctrl.signal })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((json) => {
        clearTimeout(timer);
        const point = (json[1] || []).find((p) => p.value !== null);
        if (!point) throw new Error("no data");
        return { value: point.value, year: point.date, live: true };
      });
  }

  function loadWorldBank() {
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem(WB_CACHE)) || {}; } catch (e) { cache = {}; }

    Object.keys(WB).forEach((key) => {
      const valEl = document.querySelector(`[data-wb="${key}"]`);
      const srcEl = document.querySelector(`[data-wb-src="${key}"]`);
      fetchIndicator(WB[key].code)
        .then((res) => {
          wbValues[key] = res;
          cache[key] = res;
          try { localStorage.setItem(WB_CACHE, JSON.stringify(cache)); } catch (e) { /* ничего */ }
          valEl.textContent = res.value.toFixed(1) + "%";
          srcEl.textContent = `Дүниежүзілік банк, ${res.year} ж.`;
        })
        .catch(() => {
          // Сеть недоступна — сначала кэш прошлого удачного запроса, затем зашитое значение
          const saved = cache[key] || { value: WB[key].fallback, year: WB[key].fallbackYear };
          wbValues[key] = { ...saved, live: false };
          valEl.textContent = saved.value.toFixed(1) + "%";
          srcEl.textContent = `Сақталған мән (${saved.year} ж.), желі қолжетімсіз — тексеру қажет`;
        });
    });
  }

  /* ---------- Математика ---------- */
  // Расстояние между двумя точками на Земле (формула гаверсинуса), км
  function distanceKm(a, b) {
    if (a.lat == null || b.lat == null) return null;
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // Нормирование min-max: худшее значение → 0, лучшее → 1
  function normalizer(values, higherIsBetter) {
    const min = Math.min(...values), max = Math.max(...values);
    return (v) => {
      if (max === min) return 0.5;
      const n = (v - min) / (max - min);
      return higherIsBetter ? n : 1 - n;
    };
  }

  const fmt = new Intl.NumberFormat("ru-RU");

  /* ---------- Тексты для объяснений ---------- */
  const signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmt.format(Math.abs(v));
  const STRONG = {
    salary: (r) => `орташа жалақы жоғары (${fmt.format(r.salary)} ₸)`,
    rent: (r) => `пәтер жалдау салыстырмалы түрде арзан (${fmt.format(r.rent)} ₸/ай)`,
    univ: (r) => `білім алу мүмкіндігі мол (${r.universities} ЖОО, ${r.students.toFixed(1)} мың студент)`,
    attract: (r) => r.saldo > 0
      ? `жастар мен мамандар өзге өңірлерден көп келеді (2024 ж. сальдо ${signed(r.saldo)})`
      : `өңірден кетушілер салыстырмалы түрде аз (2024 ж. сальдо ${signed(r.saldo)})`,
    home: (r, km) => (km === 0 ? "бұл — сіздің туған өңіріңіз" : `туған жеріңізге жақын (шамамен ${fmt.format(Math.round(km))} км)`),
  };
  const WEAK = {
    salary: (r) => `жалақы деңгейі салыстырмалы түрде төмен (${fmt.format(r.salary)} ₸)`,
    rent: (r) => `пәтер жалдау қымбат (${fmt.format(r.rent)} ₸/ай)`,
    univ: (r) => `ЖОО саны аз (${r.universities})`,
    attract: (r) => `өңірден көшіп кететіндер көп (2024 ж. сальдо ${signed(r.saldo)})`,
    home: (r, km) => `туған жеріңізден алыс (шамамен ${fmt.format(Math.round(km))} км)`,
  };
  const GOAL_TEXT = { study: "оқу", work: "жұмыс", both: "оқу мен жұмыс" };

  /* ---------- Основной расчёт рейтинга ---------- */
  function rank(regions, homeId, goal, w) {
    const home = regions.find((r) => r.id === homeId);
    const known = (key) => regions.map((r) => r[key]).filter((v) => v !== null && v !== undefined);
    const nSalary = normalizer(known("salary"), true);
    const nRent = normalizer(known("rent"), false);
    const nUnivCount = normalizer(known("universities"), true);
    const nStudents = normalizer(known("students"), true);
    // Тартымдылық: для сальдо берём РАНГ (место среди регионов), а не min-max —
    // иначе огромное +73 тыс. у Астаны «сжимает» все остальные регионы к нулю.
    const saldoSorted = known("saldo").slice().sort((a, b) => a - b);
    const nSaldo = (v) => (saldoSorted.length > 1 ? saldoSorted.indexOf(v) / (saldoSorted.length - 1) : 0.5);
    const dists = regions.map((r) => distanceKm(home, r)).filter((d) => d !== null);
    const maxD = Math.max(...dists, 1);

    // Поправка весов на цель пользователя
    const k = {
      study: { salary: 0.6, rent: 1, univ: 1.6, attract: 0, home: 1, univBase: 3 },
      work: { salary: 1.3, rent: 1, univ: 0.4, attract: 1, home: 1, univBase: 0 },
      both: { salary: 1, rent: 1, univ: 1.2, attract: 0.6, home: 1, univBase: 1 },
    }[goal];
    const weights = {
      salary: w.salary * k.salary,
      rent: w.rent * k.rent,
      univ: (w.univ + k.univBase) * k.univ,
      attract: 4 * k.attract, // для работы привлекательность региона (сальдо) учитывается всегда
      home: w.home * k.home,
    };
    let total = Object.values(weights).reduce((a, b) => a + b, 0);
    if (total === 0) { Object.keys(weights).forEach((x) => (weights[x] = 1)); total = 5; } // всё по нулям — равные веса

    return regions.map((r) => {
      const km = r.id === homeId ? 0 : distanceKm(home, r);
      const n = {
        salary: nSalary(r.salary),
        rent: r.rent === null || r.rent === undefined ? 0.5 : nRent(r.rent), // нет данных — нейтрально
        univ: (nUnivCount(r.universities) + nStudents(r.students)) / 2,      // ЖОО саны + студенттер
        attract: nSaldo(r.saldo),
        home: km === null ? 0.5 : 1 - km / maxD,
      };
      const score = Object.keys(n).reduce((s, f) => s + weights[f] * n[f], 0) / total * 100;
      return { region: r, score, n, km, weights };
    }).sort((a, b) => b.score - a.score);
  }

  // Генерация объяснения: 2 сильные стороны + 1 «ескеретін жайт»
  function explain(item) {
    // факторы без данных (аренда «—», неизвестное расстояние) в объяснение не попадают
    const hasData = (f) => !(f === "rent" && item.region.rent == null) && !(f === "home" && item.km === null);
    const factors = Object.keys(item.n).filter((f) => item.weights[f] > 0 && hasData(f));
    const byContribution = factors.slice().sort((a, b) => item.weights[b] * item.n[b] - item.weights[a] * item.n[a]);
    const strong = byContribution.filter((f) => item.n[f] >= 0.5).slice(0, 2);
    const weak = factors.filter((f) => item.n[f] < 0.35).sort((a, b) => item.weights[b] - item.weights[a])[0];

    let text = strong.length
      ? "Басты артықшылықтары: " + strong.map((f) => STRONG[f](item.region, item.km)).join("; ") + "."
      : "Бұл өңір көрсеткіштердің ешқайсысында көш бастамайды, бірақ жалпы теңгерімі жақсы.";
    if (weak) text += " Ескеретін жайт: " + WEAK[weak](item.region, item.km) + ".";

    // Сравнение зарплаты со средним по стране
    const avg = window.RegionsStore && RegionsStore.national ? RegionsStore.national().salary : null;
    if (avg && item.weights.salary > 0) {
      const pct = Math.round((item.region.salary / avg - 1) * 100);
      text += pct >= 0
        ? ` Жалақы ел бойынша орташадан (${fmt.format(avg)} ₸) ${pct}%-ға жоғары.`
        : ` Жалақы ел бойынша орташадан (${fmt.format(avg)} ₸) ${Math.abs(pct)}%-ға төмен.`;
    }
    return text;
  }

  /* ---------- Интерфейс ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("agent-form");
    if (!form || !window.RegionsStore) return;
    const select = document.getElementById("home");
    const output = document.getElementById("agent-output");

    loadWorldBank();

    // Ползунки: показываем значение рядом
    form.querySelectorAll('input[type="range"]').forEach((inp) => {
      const out = form.querySelector(`output[for="${inp.id}"]`);
      inp.addEventListener("input", () => (out.textContent = inp.value));
    });

    // Заполняем список регионов
    function fillSelect(regions) {
      const prev = select.value;
      const sorted = regions.slice().sort((a, b) => a.name.localeCompare(b.name, "kk"));
      select.innerHTML = sorted.map((r) => `<option value="${r.id}">${r.name.replace(/</g, "&lt;")}</option>`).join("");
      if (prev && regions.some((r) => r.id === prev)) select.value = prev;
    }
    RegionsStore.ready.then(fillSelect).catch(() => {
      select.innerHTML = "<option>Деректер жүктелмеді</option>";
      select.disabled = true;
    });
    RegionsStore.onChange(fillSelect); // таблицу изменили — обновляем список

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const regions = RegionsStore.all();
      if (!regions.length) return;
      const goal = form.querySelector('input[name="goal"]:checked').value;
      const w = {
        salary: +form.querySelector("#w-salary").value,
        rent: +form.querySelector("#w-rent").value,
        univ: +form.querySelector("#w-univ").value,
        home: +form.querySelector("#w-home").value,
      };
      const homeId = select.value;

      // Короткая анимация «агент думает»
      output.innerHTML = '<div class="card thinking">Агент деректерді талдап жатыр<span class="dots"><i></i><i></i><i></i></span></div>';

      setTimeout(() => {
        const ranked = rank(regions, homeId, goal, w);
        const top = ranked.slice(0, 3);
        const homeIndex = ranked.findIndex((x) => x.region.id === homeId);
        const homeItem = ranked[homeIndex];

        let html = `<p><b>Талдау қорытындысы.</b> Сіздің мақсатыңыз — ${GOAL_TEXT[goal]}. ${regions.length} өңірдің деректерін басымдықтарыңызға сәйкес салыстырдым. Ең қолайлы үш нұсқа:</p>`;
        html += top.map((item, i) => {
          const isHome = item.region.id === homeId;
          return `<article class="card result-card${isHome ? " stay" : ""}">
            <h3><span>${i + 1}. ${item.region.name.replace(/</g, "&lt;")}${isHome ? " — қалу" : ""}</span><span class="score">${Math.round(item.score)}</span></h3>
            <div class="bar" aria-hidden="true"><i style="width:${Math.round(item.score)}%"></i></div>
            <p style="margin:0">${explain(item)}</p>
          </article>`;
        }).join("");

        // Вариант «қалу»: свой регион в топ-3 или нет
        if (homeIndex > -1 && homeIndex < 3) {
          html += `<div class="card result-card stay"><h3>Қалу нұсқасы</h3><p style="margin:0">Сіздің өңіріңіз (${homeItem.region.name}) рейтингте ${homeIndex + 1}-орында тұр. Демек, көшпей-ақ, туған өңіріңізде ${GOAL_TEXT[goal]} мүмкіндігін пайдаланып, тұрғын үй мен отбасы жақындығынан ұтуға болады.</p></div>`;
        } else if (homeItem) {
          html += `<p class="small muted">Сіздің өңіріңіз (${homeItem.region.name}) ${ranked.length} өңірдің ішінде ${homeIndex + 1}-орында (${Math.round(homeItem.score)} ұпай). Көшу туралы шешім қабылдамас бұрын «Дипломмен – ауылға!», «Серпін» сияқты бағдарламаларды да қарастырыңыз.</p>`;
        }
        output.innerHTML = html;
      }, 700);
    });
  });
})();
