/* THE ARCHIVE · WING 02 / local journal; cross-wing sources are opt-in. */
"use strict";
(function () {
  const KEY = "ta.personal.v1",
    TAG = "the-archive/personal",
    CAP = 2500,
    MAX = 8 * 1024 * 1024;
  const KINDS = {
    film: ["Посмотрел", "Кино"],
    game: ["Играл", "Игры"],
    music: ["Слушал", "Музыка"],
    book: ["Читал", "Книги"],
    study: ["Изучил", "Исследования"],
    place: ["Посетил", "Места"],
    thought: ["Думал о", "Мысли и заметки"],
  };
  const ALL = { ...KINDS, item: ["Сохранил", "Коллекция"] };
  const safeId = (x) => typeof x === "string" && /^[a-zA-Z0-9_-]{1,90}$/.test(x);
  const trim = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const dateOK = (x) => {
    if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x) || x < "0001-01-01") return false;
    const d = new Date(x + "T12:00:00Z");
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === x;
  };
  const monthOK = (x) => typeof x === "string" && dateOK(x + "-01");
  const localDay = (d) =>
    [
      String(d.getFullYear()).padStart(4, "0"),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  const daysIn = (m) => {
    const d = new Date(m + "-01T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + 1, 0);
    return d.getUTCDate();
  };
  const shift = (m, delta) => {
    const d = new Date(m + "-01T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + delta);
    const y = d.getUTCFullYear();
    return y < 1 || y > 9999 ? m : d.toISOString().slice(0, 7);
  };
  function clean(e) {
    if (
      !e ||
      !safeId(e.id) ||
      typeof e.kind !== "string" ||
      !Object.hasOwn(KINDS, e.kind) ||
      !dateOK(e.date) ||
      typeof e.title !== "string" ||
      !e.title.trim() ||
      e.title.length > 160 ||
      typeof e.body !== "string" ||
      e.body.length > 6000
    )
      throw Error("Запись содержит неверную дату, раздел или текст.");
    return { id: e.id, date: e.date, kind: e.kind, title: e.title.trim(), body: e.body.trim() };
  }
  function decode(raw) {
    if (raw == null) return [];
    if (typeof raw !== "string" || raw.length > MAX) throw Error("Файл слишком большой.");
    let v;
    try {
      v = JSON.parse(raw);
    } catch {
      throw Error("Файл не является корректным JSON.");
    }
    if (v?.archive !== TAG || v.version !== 1 || !Array.isArray(v.entries) || v.entries.length > CAP)
      throw Error("Это не копия личного дневника версии 1.");
    const items = v.entries.map(clean);
    if (new Set(items.map((x) => x.id)).size !== items.length)
      throw Error("В копии повторяются номера записей.");
    return items;
  }
  function encode(entries) {
    if (entries.length > CAP) throw Error("Достигнут предел: 2500 записей. Скачайте копию перед очисткой.");
    const raw = JSON.stringify({ archive: TAG, version: 1, entries });
    if (raw.length > MAX) throw Error("Дневник слишком большой для локального хранения.");
    return raw;
  }
  function merge(have, added) {
    const ids = new Set(have.map((x) => x.id));
    return have.concat(added.filter((x) => !ids.has(x.id)));
  }
  const monthLabel = (m) => {
    const parts = m.split("-"),
      name = [
        "Январь",
        "Февраль",
        "Март",
        "Апрель",
        "Май",
        "Июнь",
        "Июль",
        "Август",
        "Сентябрь",
        "Октябрь",
        "Ноябрь",
        "Декабрь",
      ][+parts[1] - 1];
    return name + " " + parts[0];
  };
  const noun = (n, s) =>
    n +
    " " +
    (n % 100 >= 11 && n % 100 <= 14 ? s[2] : n % 10 === 1 ? s[0] : n % 10 >= 2 && n % 10 <= 4 ? s[1] : s[2]);
  const sorted = (xs) =>
    xs
      .slice()
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || a.title.localeCompare(b.title, "ru") || a.id.localeCompare(b.id),
      );
  const model = {
    KEY,
    KINDS,
    ALL,
    CAP,
    MAX,
    safeId,
    dateOK,
    monthOK,
    localDay,
    daysIn,
    shift,
    clean,
    decode,
    encode,
    merge,
    monthLabel,
    noun,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = model;
  if (typeof document === "undefined") return;
  const $ = (id) => document.getElementById(id),
    el = (tag, cls, txt) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (txt !== undefined) n.textContent = txt;
      return n;
    },
    opt = (v, t) => new Option(t, v),
    pad = (n) => String(n).padStart(2, "0");
  const own = (e) => !e.source,
    SAMPLE = [
      [
        "05",
        "film",
        "Париж, Техас",
        "Запомнилась пауза перед разговором. Иногда молчание держит кадр лучше реплики.",
      ],
      [
        "06",
        "music",
        "Music for Airports",
        "Слушал у окна. Объявление во дворе на секунду стало частью музыки.",
      ],
      ["11", "place", "Старая набережная", "Дошёл до конца причала. На досках остался тонкий снег."],
      ["17", "book", "Невидимые города", "Оставил закладку в главе о городах и памяти."],
      [
        "18",
        "study",
        "Как звук меняется в пустой комнате",
        "Сравнил хлопок у стены и у книжного шкафа. Завтра попробую записать разницу.",
      ],
      ["22", "game", "Journey", "До финиша дошли вдвоём, не сказав ни слова."],
      [
        "29",
        "thought",
        "О том, как проходит январь",
        "Кажется, целый месяц складывается не из событий, а из нескольких точных деталей.",
      ],
    ].map(([d, kind, title, body], i) => ({
      id: "demo" + i,
      date: "2025-01-" + d,
      kind,
      title,
      body,
      source: "Образец",
    }));
  const now = () => localDay(new Date());
  let entries = [],
    month = now().slice(0, 7),
    previousMonth = month,
    demo = false,
    view = "day",
    edit = null,
    broken = false,
    profile = [],
    profileToken = "",
    reviewReq = null,
    noticeTimer = null,
    sourceProblems = new Map(),
    storageFailure = "";
  function say(msg) {
    clearTimeout(noticeTimer);
    $("notice").textContent = msg;
    noticeTimer = setTimeout(() => {
      $("notice").textContent = "";
    }, 7000);
  }
  function noteSources() {
    const p = Array.from(sourceProblems.values());
    $("source-note").textContent =
      (p.length ? p.join(" ") + " " : "") +
      "Для оценок нужен вход в профиль сайта. В хронологии появится дата оценки, а не просмотра или игры.";
  }
  function read() {
    try {
      const next = decode(localStorage.getItem(KEY));
      entries = next;
      broken = false;
      storageFailure = "";
      return true;
    } catch {
      broken = true;
      storageFailure =
        "Дневник недоступен. Проверьте, разрешено ли браузеру хранить данные. Если формат данных повреждён, не очищайте браузер: в «Картотеке» можно скачать исходную копию.";
      return false;
    }
  }
  function change(fn) {
    if (!read()) throw Error("Исходные данные не изменены: хранилище недоступно.");
    const next = fn(entries.slice());
    const raw = encode(next);
    try {
      localStorage.setItem(KEY, raw);
    } catch {
      throw Error("Браузер не смог сохранить изменения. Проверьте свободное место и разрешение хранилища.");
    }
    entries = next;
  }
  function localSource(key, parse, flag) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        sourceProblems.delete(flag);
        return [];
      }
      if (raw.length > 12 * 1024 * 1024) throw Error();
      const v = JSON.parse(raw);
      if (v?.version !== 1) throw Error();
      const list = parse(v);
      sourceProblems.delete(flag);
      return list;
    } catch {
      sourceProblems.set(flag, "Не удалось прочитать источник «" + flag + "».");
      return [];
    }
  }
  function sourceEntries() {
    const result = [];
    if ($("research").checked)
      result.push(
        ...localSource(
          "ta.research.v1",
          (v) => {
            if (!Array.isArray(v.entries)) throw Error();
            return v.entries
              .slice(0, 5000)
              .filter((x) => x && safeId(x.id) && dateOK(x.date) && trim(x.question, 160))
              .map((x) => ({
                id: "research:" + x.id,
                date: x.date,
                kind: "study",
                title: trim(x.question, 160),
                body: "",
                source: "Research Wing",
                href: "research-wing.html#" + encodeURIComponent(x.id),
              }));
          },
          "Исследования",
        ),
      );
    else sourceProblems.delete("Исследования");
    if ($("collection").checked)
      result.push(
        ...localSource(
          "theArchive.collector.v1",
          (v) => {
            if (!Array.isArray(v.collections)) throw Error();
            const list = [];
            for (const c of v.collections) {
              if (!c || !Array.isArray(c.items)) continue;
              for (const x of c.items) {
                if (list.length >= 5000) break;
                if (!x || !safeId(x.id) || !trim(x.title, 160) || typeof x.created !== "string") continue;
                const d = new Date(x.created);
                if (!Number.isFinite(+d)) continue;
                const date = localDay(d);
                if (dateOK(date))
                  list.push({
                    id: "collector:" + x.id,
                    date,
                    kind: "item",
                    title: trim(x.title, 160),
                    body: "",
                    source: "Предмет внесён в коллекцию",
                    href: "collector-wing.html",
                  });
              }
            }
            return list;
          },
          "Коллекции",
        ),
      );
    else sourceProblems.delete("Коллекции");
    if ($("reviews").checked) {
      let token;
      try {
        token = localStorage.getItem("rated_token");
      } catch {}
      if (token && token === profileToken) result.push(...profile);
      else if (profileToken) {
        dropReviews();
        sourceProblems.set("Оценки", "Профиль изменился. Включите оценки заново.");
      }
    }
    noteSources();
    return result;
  }
  ["kind", "filter"].forEach((id) => {
    const map = id === "kind" ? KINDS : ALL;
    for (const [v, a] of Object.entries(map)) $(id).append(opt(v, a[1]));
  });
  function dial(list) {
    const ns = "http://www.w3.org/2000/svg",
      svg = $("dial"),
      active = new Set(list.map((e) => +e.date.slice(-2))),
      days = daysIn(month);
    svg.replaceChildren();
    function node(tag, attrs, t) {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      if (t !== undefined) n.textContent = t;
      svg.append(n);
    }
    function pt(r, a) {
      return [135 + r * Math.cos(a), 135 + r * Math.sin(a)];
    }
    node("circle", { cx: 135, cy: 135, r: 116, fill: "none", stroke: "#393935" });
    node("circle", { cx: 135, cy: 135, r: 93, fill: "none", stroke: "#45453e", "stroke-dasharray": "1 5" });
    for (let i = 0; i < days; i++) {
      const a = (i / days) * 2 * Math.PI - Math.PI / 2,
        on = active.has(i + 1),
        [x, y] = pt(on ? 76 : i % 5 === 0 ? 91 : 98, a),
        [xx, yy] = pt(110, a);
      node("line", {
        x1: x,
        y1: y,
        x2: xx,
        y2: yy,
        stroke: on ? "#dfcda9" : i % 5 === 0 ? "#aaa99d" : "#5d5d55",
        "stroke-width": on ? 3 : 1.1,
      });
      if (on) {
        const [cx, cy] = pt(116, a);
        node("circle", { cx, cy, r: 2.4, fill: "#dfcda9" });
      }
    }
    for (const a of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) {
      const [x, y] = pt(121, a),
        [xx, yy] = pt(128, a);
      node("line", { x1: x, y1: y, x2: xx, y2: yy, stroke: "#77776e" });
    }
    node(
      "text",
      {
        x: 135,
        y: 111,
        "text-anchor": "middle",
        fill: "#a6a69c",
        "font-size": 9,
        "letter-spacing": 2.5,
        "font-family": "monospace",
      },
      "MONTH",
    );
    node(
      "text",
      {
        x: 132,
        y: 162,
        "text-anchor": "middle",
        fill: "#f2f2ef",
        "font-size": 55,
        "letter-spacing": -5,
        "font-family": "Arial, sans-serif",
      },
      month.slice(-2),
    );
    node(
      "text",
      {
        x: 135,
        y: 181,
        "text-anchor": "middle",
        fill: "#c0b49a",
        "font-size": 9,
        "letter-spacing": 2,
        "font-family": "monospace",
      },
      month.slice(0, 4),
    );
  }
  function jump(m) {
    if (!monthOK(m)) return;
    month = m;
    render();
  }
  function resetFilters() {
    $("filter").value = "";
    $("search").value = "";
  }
  function action(label, fn, cls = "") {
    const b = el("button", cls, label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function empty(title, body, buttons) {
    const panel = el("div", "empty");
    panel.append(el("p", "code", "ЛИСТ / 00"), el("h3", "", title), el("p", "", body));
    const a = el("div", "actions");
    buttons.forEach((b) => a.append(b));
    if (a.children.length) panel.append(a);
    return panel;
  }
  function demoMode(on) {
    if (on && !demo) {
      previousMonth = month;
      month = "2025-01";
    } else if (!on && demo) month = previousMonth;
    demo = on;
    resetFilters();
    render();
    $("folio").scrollIntoView();
  }
  function drawCard(x) {
    const art = el("article", "entry");
    art.append(
      el("p", "code", view === "day" ? ALL[x.kind][1] : x.date.split("-").reverse().join(".")),
      el("h4", "", x.title),
    );
    if (x.body) art.append(el("p", "entry-text", x.body));
    if (own(x)) art.append(action("Открыть запись ↗", () => openEditor(x), "plain"));
    else if (x.href) {
      const a = el("a", "", x.source + " ↗");
      a.href = x.href;
      art.append(a);
    } else if (x.source !== "Образец") art.append(el("p", "sub", x.source));
    return art;
  }
  function render() {
    if (!monthOK(month)) month = now().slice(0, 7);
    const all = demo ? SAMPLE : [...entries, ...sourceEntries()],
      list = sorted(all.filter((e) => e.date.slice(0, 7) === month)),
      uniq = new Set(list.map((e) => e.date)).size,
      query = $("search").value.trim().toLocaleLowerCase("ru"),
      kind = $("filter").value,
      filtered = list.filter(
        (e) =>
          (!kind || kind === e.kind) &&
          (!query || (e.title + " " + e.body).toLocaleLowerCase("ru").includes(query)),
      );
    const months = new Map();
    for (const e of all) {
      const m = e.date.slice(0, 7);
      months.set(m, (months.get(m) || 0) + 1);
    }
    const cur = now().slice(0, 7);
    $("month-index").hidden =
      demo || (!months.size && month === cur) || (months.size === 1 && months.has(month) && month === cur);
    $("today").hidden = month === cur;
    $("occupied").replaceChildren(opt("", "Месяцы с записями"));
    for (const m of [...months.keys()].sort().reverse())
      $("occupied").append(opt(m, monthLabel(m) + " · " + months.get(m)));
    $("occupied").value = months.has(month) ? month : "";
    $("occupied").disabled = !months.size;
    $("period-title").textContent = monthLabel(month);
    $("picker").value = month;
    $("picker").disabled = demo;
    $("prev").disabled = demo || month === "0001-01";
    $("next").disabled = demo || month === "9999-12";
    $("new").disabled = demo || broken;
    $("month-stat").textContent =
      noun(list.length, ["запись", "записи", "записей"]) +
      " · " +
      noun(uniq, ["день", "дня", "дней"]) +
      " из " +
      daysIn(month);
    $("mode").textContent = demo ? "ОБРАЗЕЦ" : "ЛИЧНАЯ ХРОНОЛОГИЯ";
    $("demo-band").hidden = !demo;
    $("by-day").setAttribute("aria-pressed", String(view === "day"));
    $("by-kind").setAttribute("aria-pressed", String(view === "kind"));
    $("folio-number").textContent = "FOLIO / " + month.replace("-", ".");
    dial(list);
    const out = $("timeline");
    out.replaceChildren();
    if (broken && !demo) out.append(el("p", "warning", storageFailure));
    if (!filtered.length) {
      if (list.length) {
        out.append(
          empty("Совпадений нет", "Снимите фильтр или попробуйте другое слово.", [
            action("Сбросить фильтры", () => {
              resetFilters();
              render();
            }),
          ]),
        );
        return;
      }
      const bs = [];
      if (!demo && !broken) bs.push(action("Оставить первую запись", () => openEditor(), "bright"));
      if (!demo) bs.push(action("Посмотреть образец ↗", () => demoMode(true), "plain"));
      out.append(
        empty(
          "Месяц ещё пуст",
          "Запишите одно впечатление. Оно появится здесь и оставит отметку на круге месяца.",
          bs,
        ),
      );
      return;
    }
    const groups = new Map();
    for (const e of filtered) {
      const k = view === "day" ? e.date : e.kind;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(e);
    }
    const keys = view === "day" ? [...groups.keys()] : Object.keys(ALL).filter((k) => groups.has(k));
    for (const k of keys) {
      const rows = groups.get(k),
        group = el("section", "group"),
        d = view === "day" ? new Date(k + "T12:00:00Z") : null,
        h = el(
          "h3",
          "group-heading",
          d
            ? new Intl.DateTimeFormat("ru", { day: "numeric", month: "short", timeZone: "UTC" }).format(d)
            : ALL[k][0],
        );
      h.append(
        el(
          "small",
          "",
          d
            ? new Intl.DateTimeFormat("ru", { weekday: "long", timeZone: "UTC" }).format(d)
            : noun(rows.length, ["запись", "записи", "записей"]),
        ),
      );
      group.append(h);
      const col = el("div", "");
      for (const x of rows) col.append(drawCard(x));
      group.append(col);
      out.append(group);
    }
  }
  function openEditor(item = null, preset = null) {
    if (demo || !read()) {
      render();
      return;
    }
    if (item) {
      const current = entries.find((x) => x.id === item.id);
      if (!current) {
        say("Запись уже удалена в другой вкладке.");
        render();
        return;
      }
      item = current;
    }
    edit = item ? { ...item } : null;
    $("entry-form").reset();
    $("form-error").textContent = "";
    $("editor-title").textContent = edit ? "Личная запись" : "Новая запись";
    $("date").value = item?.date || (month === now().slice(0, 7) ? now() : month + "-01");
    $("kind").value = item?.kind || preset?.kind || "thought";
    $("title").value = item?.title || preset?.title || "";
    $("body").value = item?.body || "";
    $("delete").hidden = !edit;
    $("editor").showModal();
    (preset ? $("date") : $("title")).focus();
  }
  const equal = (a, b) => a && b && ["id", "kind", "date", "title", "body"].every((k) => a[k] === b[k]);
  function validCurrent(arr) {
    const i = arr.findIndex((x) => x.id === edit.id);
    if (i < 0 || !equal(arr[i], edit))
      throw Error("Эта запись изменилась в другой вкладке. Закройте форму и снова откройте запись.");
    return i;
  }
  function uid() {
    return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }
  $("entry-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    try {
      const e = clean({
        id: edit?.id || uid(),
        kind: $("kind").value,
        date: $("date").value,
        title: $("title").value,
        body: $("body").value,
      });
      change((xs) => {
        if (edit) xs[validCurrent(xs)] = e;
        else xs.push(e);
        return xs;
      });
      month = e.date.slice(0, 7);
      resetFilters();
      $("editor").close();
      render();
      say("Сохранено в дневнике этого браузера.");
    } catch (err) {
      $("form-error").textContent = err.message;
    }
  });
  $("cancel").onclick = () => $("editor").close();
  $("delete").onclick = () => {
    if (!edit) return;
    $("confirm-copy").textContent = "«" + edit.title + "» исчезнет из дневника на этом устройстве.";
    $("confirm").showModal();
    $("keep").focus();
  };
  $("keep").onclick = () => $("confirm").close();
  $("erase").onclick = () => {
    if (!edit) return;
    try {
      change((xs) => {
        xs.splice(validCurrent(xs), 1);
        return xs;
      });
      $("confirm").close();
      $("editor").close();
      render();
      say("Запись удалена.");
    } catch (err) {
      $("confirm").close();
      $("form-error").textContent = err.message;
    }
  };
  function exportFile() {
    let raw;
    try {
      raw = localStorage.getItem(KEY);
      if (raw === null) raw = encode([]);
    } catch {
      say("Не удалось прочитать данные браузера.");
      return;
    }
    const b = new Blob([raw], { type: "application/json" }),
      url = URL.createObjectURL(b),
      a = el("a");
    a.href = url;
    a.download = "archive-personal-" + now() + (broken ? "-raw" : "") + ".json";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    say("Подготовлена копия всех личных записей.");
  }
  $("export").onclick = exportFile;
  $("import").onclick = () => $("file").click();
  $("file").onchange = async () => {
    const f = $("file").files[0];
    $("file").value = "";
    if (!f) return;
    try {
      if (f.size > MAX * 3) throw Error("Копия слишком большая.");
      const incoming = decode(await f.text());
      let count = 0;
      change((xs) => {
        const out = merge(xs, incoming);
        count = out.length - xs.length;
        return out;
      });
      if (count && incoming.length) month = sorted(incoming)[0].date.slice(0, 7);
      demo = false;
      resetFilters();
      render();
      say("Добавлено записей: " + count + ". Совпадающие номера не перезаписаны.");
    } catch (err) {
      say("Импорт не выполнен. " + err.message);
    }
  };
  function dropReviews() {
    if (reviewReq) reviewReq.abort();
    reviewReq = null;
    profile = [];
    profileToken = "";
    $("reviews").checked = false;
    sourceProblems.delete("Оценки");
  }
  async function loadReviews() {
    if (!$("reviews").checked) {
      dropReviews();
      render();
      return;
    }
    let token;
    try {
      token = localStorage.getItem("rated_token");
    } catch {}
    if (!token) {
      dropReviews();
      sourceProblems.set("Оценки", "Сначала войдите через раздел кино или игр.");
      render();
      say("В этом браузере нет активного входа в профиль.");
      return;
    }
    if (reviewReq) reviewReq.abort();
    const ctl = new AbortController();
    reviewReq = ctl;
    const timeout = setTimeout(() => ctl.abort(), 16000);
    sourceProblems.set("Оценки", "Загружаем оценки…");
    noteSources();
    try {
      const r = await fetch("/api/profile/reviews", {
        headers: { Authorization: "Bearer " + token },
        signal: ctl.signal,
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
      });
      if (!r.ok)
        throw Error(
          r.status === 401 || r.status === 403 ? "Вход в профиль истёк." : "Профиль временно недоступен.",
        );
      const rows = await r.json();
      if (!Array.isArray(rows)) throw Error("Ответ профиля не распознан.");
      if (reviewReq !== ctl || !$("reviews").checked) return;
      if (token !== localStorage.getItem("rated_token"))
        throw Error("Профиль изменился. Включите оценки заново.");
      profile = rows.slice(0, 5000).flatMap((x) => {
        if (
          !x ||
          !["movie", "tv", "game"].includes(x.mediaType) ||
          !safeId(x._id) ||
          typeof x.createdAt !== "string"
        )
          return [];
        const t = new Date(x.createdAt);
        if (!Number.isFinite(+t)) return [];
        const date = localDay(t);
        if (!dateOK(date)) return [];
        return [
          {
            id: "review:" + x._id,
            kind: x.mediaType === "game" ? "game" : "film",
            date,
            title:
              trim(x.title, 160) ||
              (x.mediaType === "game" ? "Игра" : "Кино") +
                " · " +
                trim(String(x.tmdbId || "без названия"), 30),
            body: "",
            source: "Дата оценки · профиль",
          },
        ];
      });
      profileToken = token;
      sourceProblems.set(
        "Оценки",
        profile.length ? "Загружено оценок: " + profile.length + "." : "У профиля пока нет оценок.",
      );
      if (profile.length)
        say(
          "Оценки добавлены к просмотру. Последняя: " + monthLabel(sorted(profile)[0].date.slice(0, 7)) + ".",
        );
    } catch (e) {
      if (reviewReq !== ctl) return;
      dropReviews();
      sourceProblems.set(
        "Оценки",
        e.name === "AbortError"
          ? "Профиль не успел ответить. Попробуйте ещё раз."
          : e.message === "Failed to fetch"
            ? "Нет связи с профилем."
            : e.message,
      );
    } finally {
      clearTimeout(timeout);
      if (reviewReq === ctl) reviewReq = null;
      render();
    }
  }
  $("occupied").onchange = () => {
    if (monthOK($("occupied").value)) {
      resetFilters();
      jump($("occupied").value);
    }
  };
  $("today").onclick = () => {
    resetFilters();
    jump(now().slice(0, 7));
  };
  $("prev").onclick = () => jump(shift(month, -1));
  $("next").onclick = () => jump(shift(month, 1));
  $("picker").onchange = () => {
    if (monthOK($("picker").value)) jump($("picker").value);
    else $("picker").value = month;
  };
  $("search").oninput = render;
  $("filter").onchange = render;
  $("new").onclick = () => openEditor();
  $("by-kind").onclick = () => {
    view = "kind";
    render();
  };
  $("by-day").onclick = () => {
    view = "day";
    render();
  };
  $("demo").onclick = () => demoMode(true);
  $("leave-demo").onclick = () => demoMode(false);
  $("research").onchange = render;
  $("collection").onchange = render;
  $("reviews").onchange = loadReviews;
  function recheck() {
    read();
    render();
  }
  window.addEventListener("storage", (e) => {
    if (
      !e.key ||
      e.key === KEY ||
      e.key === "rated_token" ||
      (e.key === "ta.research.v1" && $("research").checked) ||
      (e.key === "theArchive.collector.v1" && $("collection").checked)
    )
      recheck();
  });
  window.addEventListener("pageshow", recheck);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") recheck();
  });
  read();
  render();
  // Only public catalogue links use this transport. Personal diary text never enters a URL.
  const h = location.hash;
  if (h.startsWith("#kind=")) {
    const p = new URLSearchParams(h.slice(1)),
      k = p.get("kind"),
      t = trim(p.get("title"), 160);
    if ((k === "book" || k === "music") && t) {
      try {
        history.replaceState(null, "", location.pathname + location.search);
      } catch {}
      openEditor(null, { kind: k, title: t });
    }
  }
})();
