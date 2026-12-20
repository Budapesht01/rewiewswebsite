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
  // Catalogue identities ride in the existing ID field. This keeps both v1 backup formats compatible.
  const culture = new Set(["film", "game", "music", "book"]);
  const sourceNames = {
    movie: "Из кинозала · фильм",
    tv: "Из кинозала · сериал",
    game: "Из зала игр",
    music: "Из музыкального зала",
    book: "Из литературного зала",
  };
  const fold = (s) =>
    typeof s === "string"
      ? s.normalize("NFKC").toLocaleLowerCase("ru").replace(/ё/g, "е").replace(/\s+/g, " ").trim()
      : "";
  const mediaIdOK = (id) => /^[1-9]\d{0,15}$/.test(id) && Number.isSafeInteger(Number(id));
  function catalogue(kind, media, provider, ref) {
    if (!culture.has(kind) || typeof ref !== "string") return "";
    if (kind === "film") {
      media = media || "movie";
      provider = provider || "tmdb";
      if (!["movie", "tv"].includes(media) || !["tmdb", "kp"].includes(provider) || !mediaIdOK(ref))
        return "";
    } else if (kind === "game") {
      media = "game";
      provider = provider || "rawg";
      if (provider !== "rawg" || !mediaIdOK(ref)) return "";
    } else if (kind === "music") {
      media = provider = "music";
      if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(ref)) return "";
    } else {
      media = provider = "book";
      if (!/^L\d{3}$/.test(ref)) return "";
    }
    return [provider, media, ref].join("_");
  }
  function storedCatalog(e) {
    const m = /^cat_([a-z]+)_([a-z]+)_([a-zA-Z0-9-]+)_[a-z0-9]+$/.exec(e.id);
    return m ? catalogue(e.kind, m[2], m[1], m[3]) : "";
  }
  function entryOrigin(e) {
    const ref = storedCatalog(e);
    if (ref) return sourceNames[ref.split("_")[1]];
    const via = /^via_(movie|tv|game|music|book)_[a-z0-9]+$/.exec(e.id);
    const k = via?.[1];
    return k && (k === e.kind || (e.kind === "film" && (k === "movie" || k === "tv"))) ? sourceNames[k] : "";
  }
  const entryKey = (e) => e.catalog || storedCatalog(e);
  function prepare(hash) {
    if (typeof hash !== "string" || hash.length > 2300 || !hash.startsWith("#")) return null;
    const p = new URLSearchParams(hash.slice(1));
    const raw = p.get("kind"),
      kind = ["movie", "tv", "cinema"].includes(raw) ? "film" : raw;
    const title = trim(p.get("title"), 160);
    if (!title || !culture.has(kind)) return null;
    const media = kind === "film" ? p.get("media") || (raw === "tv" ? "tv" : "movie") : kind;
    return {
      kind,
      title,
      catalog: catalogue(kind, media, p.get("provider"), p.get("ref")),
      originKind: Object.hasOwn(sourceNames, media) ? media : kind === "film" ? "movie" : kind,
      origin: sourceNames[media] || sourceNames[kind] || "Из кинозала",
    };
  }
  const reviewTypes = Object.freeze({
    movie: { kind: "film", name: "Кино", href: "cinema.html" },
    tv: { kind: "film", name: "Кино", href: "cinema.html" },
    game: { kind: "game", name: "Игра", href: "game.html" },
    music: { kind: "music", name: "Альбом", href: "music.html", param: "album" },
    book: { kind: "book", name: "Книга", href: "literature.html", param: "book" },
  });
  const ratingNumber = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
  function profileReview(row, allowed) {
    if (
      !row ||
      typeof row.mediaType !== "string" ||
      !allowed.includes(row.mediaType) ||
      !Object.hasOwn(reviewTypes, row.mediaType) ||
      !safeId(row._id) ||
      typeof row.createdAt !== "string" ||
      row.createdAt[10] !== "T" ||
      !dateOK(row.createdAt.slice(0, 10))
    ) return null;
    // These are dates of submitted ratings, not dates of catalogue visits or experiences.
    const t = new Date(row.createdAt);
    if (!Number.isFinite(+t)) return null;
    const date = localDay(t);
    if (!dateOK(date)) return null;
    const m = reviewTypes[row.mediaType];
    const exhibit = m.kind === "music" || m.kind === "book";
    const ref = exhibit ? row.exhibitId : typeof row.tmdbId === "number" ? String(row.tmdbId) : row.tmdbId;
    const catalog = catalogue(m.kind, row.mediaType, null, ref);
    if (exhibit && !catalog) return null;
    const title = trim(row.title, 160) || m.name + (catalog ? " · " + ref : " без названия");
    const href = m.param && catalog ? m.href + "#" + new URLSearchParams({ [m.param]: ref }) : m.href;
    const score =
      typeof row.totalScore === "number" && Number.isFinite(row.totalScore) && row.totalScore >= 0 && row.totalScore <= 110
        ? ratingNumber.format(row.totalScore) + " / 110"
        : null;
    const source = exhibit ? "Оценка в профиле" + (score ? " · " + score : "") : "Дата оценки · профиль";
    return {
      id: "review:" + row.mediaType + ":" + row._id,
      kind: m.kind,
      date,
      title,
      body: "",
      catalog,
      rating: true,
      source,
      href,
    };
  }
  function sameMedia(a, b) {
    if (a.date !== b.date || a.kind !== b.kind || !culture.has(a.kind)) return false;
    const ka = entryKey(a),
      kb = entryKey(b);
    if (ka && kb) return ka === kb;
    const ta = fold(a.title),
      tb = fold(b.title);
    return Boolean(
      ta &&
        tb &&
        (ta === tb ||
          (a.aliases || []).some((x) => fold(x) === tb) ||
          (b.aliases || []).some((x) => fold(x) === ta)),
    );
  }
  function merge(have, added) {
    const ids = new Set(have.map((x) => x.id)),
      result = have.slice();
    const dayKind = new Map();
    const bucket = (e) => {
      const k = e.date + "/" + e.kind;
      if (!dayKind.has(k)) dayKind.set(k, []);
      return dayKind.get(k);
    };
    for (const e of have) bucket(e).push(e);
    for (const e of added) {
      if (ids.has(e.id) || bucket(e).some((x) => x.body === e.body && sameMedia(x, e))) continue;
      ids.add(e.id);
      bucket(e).push(e);
      result.push(e);
    }
    return result;
  }
  function combined(ownEntries, sourceEntries) {
    const group = new Map(),
      result = [];
    for (const entry of [...ownEntries, ...sourceEntries]) {
      const e = {
        ...entry,
        origins:
          entry.source && entry.source !== "Образец" ? [{ label: entry.source, href: entry.href }] : [],
      };
      // Publishing an album or book review never becomes a listening or reading event.
      const distinctRating = e.rating && (e.kind === "music" || e.kind === "book");
      const k = e.date + "/" + e.kind + (distinctRating ? "/rating" : "");
      if (!group.has(k)) group.set(k, []);
      const list = group.get(k);
      if (e.source && list.some((x) => x.id === e.id)) continue;
      if (e.source && culture.has(e.kind)) {
        const peers = list.filter((x) => sameMedia(x, e));
        const identities = new Set(peers.map(entryKey).filter(Boolean));
        const target = identities.size < 2 ? peers[0] : null;
        if (target) {
          if (!entryKey(target) && entryKey(e)) target.catalog = entryKey(e);
          for (const o of e.origins)
            if (!target.origins.some((x) => x.label === o.label && x.href === o.href)) target.origins.push(o);
          continue;
        }
      }
      result.push(e);
      list.push(e);
    }
    return result;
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
    catalogue,
    prepare,
    entryKey,
    sameMedia,
    combined,
    profileReview,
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
  const profileControls = Object.freeze({
    reviews: { label: "кино и игры", types: ["movie", "tv", "game"] },
    "music-reviews": { label: "альбомы", types: ["music"], query: "music" },
    "book-reviews": { label: "книги", types: ["book"], query: "book" },
  });
  const profileIds = Object.keys(profileControls);
  const profileState = new Map();
  const sourceControls = ["music-source", "books-source", ...profileIds, "research", "collection"];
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
    noticeTimer = null,
    sourceProblems = new Map(),
    storageFailure = "",
    presetEntry = null;
  function say(msg) {
    clearTimeout(noticeTimer);
    $("notice").textContent = msg;
    noticeTimer = setTimeout(() => {
      $("notice").textContent = "";
    }, 7000);
  }
  function noteSources() {
    const n = sourceControls.filter((id) => $(id).checked).length;
    $("source-count").textContent = n ? noun(n, ["ИСТОЧНИК", "ИСТОЧНИКА", "ИСТОЧНИКОВ"]) : "НЕ ПОДКЛЮЧЕНЫ";
    const p = Array.from(sourceProblems.values());
    const note =
      (p.length ? p.join(" ") + " " : "") +
      "Для оценок нужен вход в профиль. Показываем дату оценки, а не дату просмотра, игры, прослушивания или чтения.";
    if ($("source-note").textContent !== note) $("source-note").textContent = note;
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
    if ($("music-source").checked)
      result.push(
        ...localSource(
          "ta.music.v1",
          (v) => {
            if (!Array.isArray(v.entries)) throw Error();
            return v.entries.slice(0, 5000).flatMap((x) => {
              if (!x || !safeId(x.id) || !dateOK(x.date) || !trim(x.title, 160)) return [];
              const title = trim(x.title, 160),
                artist = trim(x.artist, 100);
              return [
                {
                  id: "music:" + x.id,
                  date: x.date,
                  kind: "music",
                  title: trim([artist, title].filter(Boolean).join(" · "), 160),
                  aliases: [title],
                  body: "",
                  catalog: catalogue("music", null, null, x.albumId),
                  source: "Журнал музыки · прослушивание",
                  href: "music.html",
                },
              ];
            });
          },
          "Музыка",
        ),
      );
    else sourceProblems.delete("Музыка");
    if ($("books-source").checked)
      result.push(
        ...localSource(
          "the-archive.literature.reading.v1",
          (v) => {
            if (!v.records || typeof v.records !== "object" || Array.isArray(v.records)) throw Error();
            const publicTitles = globalThis.archiveBookTitles;
            return Object.entries(v.records)
              .slice(0, 5000)
              .flatMap(([id, x]) => {
                if (!x || x.status !== "read" || !safeId(id) || !dateOK(x.day)) return [];
                const custom = x.custom === true && /^U[0-9a-z-]+$/.test(id);
                const labelled =
                  !x.custom && /^L\d{3}$/.test(id) && publicTitles && Object.hasOwn(publicTitles, id);
                const title = trim(custom ? x.title : labelled ? publicTitles[id] : "", 160);
                if (!title) return [];
                return [
                  {
                    id: "books:" + id,
                    date: x.day,
                    kind: "book",
                    title,
                    body: "",
                    catalog: custom ? "" : catalogue("book", null, null, id),
                    source: "Книжная полка · прочитано",
                    href: "literature.html",
                  },
                ];
              });
          },
          "Книги",
        ),
      );
    else sourceProblems.delete("Книги");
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
    if (profileState.size) {
      const token = currentToken();
      for (const [id, state] of profileState) {
        if (state.token !== token) {
          dropProfile(id);
          sourceProblems.set(id, "Профиль изменился. Включите оценки заново.");
        } else if ($(id).checked) result.push(...state.rows);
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
    $("period-title").focus({preventScroll:true});
    $("folio").scrollIntoView();
  }
  function drawCard(x) {
    const art = el("article", "entry");
    const category = x.rating ? "Оценка · " + ALL[x.kind][1] : ALL[x.kind][1];
    art.append(
      el("p", "code", view === "day" ? category : x.date.split("-").reverse().join(".")),
      el("h4", "", x.title),
    );
    if (x.body) art.append(el("p", "entry-text", x.body));
    const meta = el("div", "entry-origins");
    if (own(x)) {
      meta.append(el("span", "", entryOrigin(x) || "Мой дневник"));
      art.append(action("Открыть запись ↗", () => openEditor(x), "plain"));
    }
    for (const origin of x.origins || []) {
      if (origin.href) {
        const a = el("a", "", origin.label + " ↗");
        a.href = origin.href;
        meta.append(a);
      } else meta.append(el("span", "", origin.label));
    }
    if (meta.children.length) art.insertBefore(meta, own(x) ? art.lastChild : null);
    return art;
  }
  // The atlas is a view of the current folio, not a second store of memories.
  // Empty dates open a local draft; occupied dates link directly to their entries.
  function focusInLedger(target) {
    const node = $(target) || $("chron-title");
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "start" });
  }
  function atlas(list) {
    const byDate = new Map(), byType = new Map();
    for (const e of list) {
      byDate.set(e.date, (byDate.get(e.date) || 0) + 1);
      const group = byType.get(e.kind) || { count: 0, latest: "" };
      group.count += 1;
      if (!group.latest) group.latest = e.title;
      byType.set(e.kind, group);
    }
    const label = monthLabel(month), dayfmt = new Intl.DateTimeFormat("ru", {
      day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
    });
    $("cover-date").textContent = label;
    $("cover-status").textContent = demo ? "ОБРАЗЕЦ · 7 ЗАПИСЕЙ" : "ЛИЧНЫЙ ЛИСТ";
    $("chron-stamp").textContent = (demo ? "ОБРАЗЕЦ / " : "") + label;
    $("cover-sample").textContent = demo ? "В мой архив ↗" : "Образец: январь 2025 ↗";
    $("cover-new").disabled = demo || broken;
    $("calendar-hint").textContent = demo || broken
      ? "Дни с отметкой открывают записи. Остальные дни пусты."
      : "День с отметкой открывает записи. Пустая дата начинает новую запись.";
    const dates = document.createDocumentFragment(), themes = document.createDocumentFragment();
    for (let d=1; d<=daysIn(month); d++) {
      const date = month+"-"+pad(d), count = byDate.get(date) || 0;
      const title = dayfmt.format(new Date(date+"T12:00:00Z"));
      const day = action(pad(d), () => {
        if (count) {
          resetFilters(); view = "day"; render(); focusInLedger("journal-"+date);
        } else if (!demo && !broken) {
          openEditor(); if ($("editor").open) $("date").value = date;
        }
      }, "journal-day");
      if (d === 1) day.style.gridColumnStart = String(1+((new Date(date+"T12:00:00Z").getUTCDay()+6)%7));
      day.disabled = !count && (demo || broken);
      if (count) day.classList.add("occupied");
      day.setAttribute("aria-label", title + ": " + (count ? noun(count,["запись","записи","записей"]) : demo || broken ? "нет записей" : "добавить запись"));
      if (!demo && date === now()) day.setAttribute("aria-current","date");
      dates.append(day);
    }
    for (const [k,v] of Object.entries(ALL)) {
      const data = byType.get(k);
      if (k === "item" && !data) continue;
      const btn = action("", () => {
        if (data) {
          resetFilters(); $("filter").value = k; render(); focusInLedger("chron-title");
        } else if (KINDS[k] && !demo && !broken) {
          openEditor(); if ($("editor").open) $("kind").value = k;
        }
      }, "subject-row");
      btn.disabled = !data && (demo || broken);
      btn.setAttribute("aria-label", data ? v[1]+": "+noun(data.count,["запись","записи","записей"])+". Показать в ленте" : v[1]+(btn.disabled ? ": нет записей" : ": добавить запись"));
      const title = el("span","subject-name",v[1]);
      if (data && data.latest) title.append(el("small","",data.latest));
      btn.append(title, el("span","subject-count",data ? pad(data.count)+" ↗" : btn.disabled ? "—" : "+"));
      themes.append(btn);
    }
    $("day-plates").replaceChildren(dates);
    $("topic-plates").replaceChildren(themes);
  }
  function render() {
    if (!monthOK(month)) month = now().slice(0, 7);
    const all = demo ? SAMPLE : combined(entries, sourceEntries()),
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
    $("month-sources").hidden = demo;
    $("by-day").setAttribute("aria-pressed", String(view === "day"));
    $("by-kind").setAttribute("aria-pressed", String(view === "kind"));
    $("folio-number").textContent = "FOLIO / " + month.replace("-", ".");
    dial(list);
    atlas(list);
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
      const k = view === "day" ? e.date : e.rating ? "rating-" + e.kind : e.kind;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(e);
    }
    const ratings = {
      "rating-film": "Оценил кино",
      "rating-game": "Оценил игры",
      "rating-music": "Оценил музыку",
      "rating-book": "Оценил книги",
    };
    const keys =
      view === "day"
        ? [...groups.keys()]
        : [...Object.keys(ALL), ...Object.keys(ratings)].filter((k) => groups.has(k));
    for (const k of keys) {
      const rows = groups.get(k),
        group = el("section", "group"),
        d = view === "day" ? new Date(k + "T12:00:00Z") : null,
        h = el(
          "h3",
          "group-heading",
          d
            ? new Intl.DateTimeFormat("ru", { day: "numeric", month: "short", timeZone: "UTC" }).format(d)
            : ratings[k] || ALL[k][0],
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
      if (d) { h.id = "journal-" + k; h.tabIndex = -1; }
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
    presetEntry = preset;
    $("draft-origin").textContent = preset?.origin || (item && entryOrigin(item)) || "";
    $("draft-origin").hidden = !$("draft-origin").textContent;
    $("entry-form").reset();
    $("form-error").textContent = "";
    $("editor-title").textContent = edit ? "Личная запись" : "Новая запись";
    $("date").value = item?.date || (preset || month === now().slice(0, 7) ? now() : month + "-01");
    $("kind").value = item?.kind || preset?.kind || "thought";
    $("kind").disabled = !!(item && storedCatalog(item));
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
      const prefilled =
        presetEntry &&
        $("kind").value === presetEntry.kind &&
        fold($("title").value) === fold(presetEntry.title);
      const generated = uid();
      const tail = generated.replace(/-/g, "").slice(0, 32);
      const id =
        edit?.id ||
        (prefilled
          ? (presetEntry.catalog ? "cat_" + presetEntry.catalog : "via_" + presetEntry.originKind) +
            "_" +
            tail
          : generated);
      const e = clean({
        id,
        kind: $("kind").value,
        date: $("date").value,
        title: $("title").value,
        body: $("body").value,
      });
      change((xs) => {
        if (xs.some((x) => x.id !== edit?.id && sameMedia(x, e) && (!e.body || x.body === e.body)))
          throw Error("Запись на эту дату уже есть. Чтобы отметить повтор, выберите другой день.");
        if (edit) xs[validCurrent(xs)] = e;
        else xs.push(e);
        return xs;
      });
      month = e.date.slice(0, 7);
      resetFilters();
      $("editor").close();
      render();
      if (prefilled) $("folio").scrollIntoView();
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
      say("Добавлено записей: " + count + ". Повторы не добавлены, прежние записи сохранены.");
    } catch (err) {
      say("Импорт не выполнен. " + err.message);
    }
  };
  function currentToken() {
    try {
      return localStorage.getItem("rated_token") || "";
    } catch { return ""; }
  }
  function dropProfile(id) {
    profileState.get(id)?.request?.abort();
    profileState.delete(id);
    $(id).checked = false;
    sourceProblems.delete(id);
  }
  async function loadProfile(id) {
    if (!$(id).checked) {
      dropProfile(id);
      render();
      return;
    }
    const spec = profileControls[id];
    const token = currentToken();
    if (!token) {
      dropProfile(id);
      sourceProblems.set(id, "Войдите в профиль сайта, чтобы показать оценки (" + spec.label + ").");
      render();
      say("В этом браузере нет активного входа в профиль.");
      return;
    }
    profileState.get(id)?.request?.abort();
    const ctl = new AbortController();
    const state = { token, request: ctl, rows: [] };
    profileState.set(id, state);
    const timeout = setTimeout(() => ctl.abort(), 16000);
    const active = () => profileState.get(id) === state && $(id).checked;
    sourceProblems.set(id, "Загружаем оценки: " + spec.label + "…");
    noteSources();
    try {
      const r = await fetch("/api/profile/reviews" + (spec.query ? "?type=" + spec.query : ""), {
        method: "GET",
        headers: { Authorization: "Bearer " + token },
        signal: ctl.signal,
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
      });
      if (!active()) return;
      if (currentToken() !== token) {
        dropProfile(id);
        sourceProblems.set(id, "Профиль изменился. Включите оценки заново.");
        render();
        return;
      }
      if (r.status === 401 || r.status === 403) {
        for (const [source, entry] of profileState) if (entry.token === token) dropProfile(source);
        sourceProblems.set(id, "Вход в профиль истёк. Войдите заново.");
        render();
        return;
      }
      if (!r.ok) throw Error();
      const payload = await r.json();
      if (!active()) return;
      if (currentToken() !== token) {
        dropProfile(id);
        sourceProblems.set(id, "Профиль изменился. Включите оценки заново.");
        render();
        return;
      }
      if (!Array.isArray(payload)) throw Error();
      const rows = new Map();
      for (const row of payload.slice(0, 5000)) {
        const e = profileReview(row, spec.types);
        if (e && !rows.has(e.id)) rows.set(e.id, e);
      }
      state.rows = [...rows.values()];
      const label = spec.label[0].toUpperCase() + spec.label.slice(1);
      const count = rows.size ? noun(rows.size, ["оценка", "оценки", "оценок"]) : "оценок пока нет";
      sourceProblems.set(id, label + ": " + count + ".");
      if (rows.size) {
        const lastMonth = monthLabel(sorted(state.rows)[0].date.slice(0, 7));
        say("Оценки видны в хронологии (" + spec.label + "). Последняя: " + lastMonth + ".");
      }
    } catch (e) {
      if (!active()) return;
      dropProfile(id);
      const timeoutNote = e?.name === "AbortError" ? "Профиль не успел ответить. " : "";
      sourceProblems.set(id, "Не удалось показать оценки (" + spec.label + "). " + timeoutNote + "Попробуйте ещё раз.");
      render();
    } finally {
      clearTimeout(timeout);
      if (active()) {
        state.request = null;
        render();
      }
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
  $("cover-sample").onclick = () => demoMode(!demo);
  $("cover-new").onclick = () => openEditor();
  $("leave-demo").onclick = () => demoMode(false);
  for (const id of sourceControls) {
    $(id).onchange = Object.hasOwn(profileControls, id) ? () => loadProfile(id) : render;
  }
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
      (e.key === "ta.music.v1" && $("music-source").checked) ||
      (e.key === "the-archive.literature.reading.v1" && $("books-source").checked) ||
      (e.key === "theArchive.collector.v1" && $("collection").checked)
    )
      recheck();
  });
  window.addEventListener("pageshow", recheck);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") recheck();
  });
  for (const id of sourceControls) $(id).checked = false;
  read();
  render();
  // Only public catalogue links use this transport. Personal diary text never enters a URL.
  function fromCatalogue() {
    const preset = prepare(location.hash);
    if (!preset || $("editor").open || demo) return;
    try {
      history.replaceState(null, "", location.pathname + location.search);
    } catch {}
    openEditor(null, preset);
  }
  fromCatalogue();
  window.addEventListener("hashchange", fromCatalogue);
})();
