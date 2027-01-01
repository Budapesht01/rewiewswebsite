import { isMedia } from "./media.js";
const id = () => crypto.randomUUID();
export function initial() {
  const tags = (list, group) =>
    list.map(([icon, name]) => ({ id: id(), name, icon, ...(group ? { group } : {}) }));
  return {
    version: 1,
    theme: "paper",
    entries: [],
    goals: [],
    reminders: [],
    moods: ["Тяжело", "Плохо", "Ровно", "Хорошо", "Отлично"].map((name) => ({ name, icon: "" })),
    emotions: tags([
      ["☼", "Радость"],
      ["◌", "Покой"],
      ["∿", "Тревога"],
      ["☂", "Грусть"],
      ["↗", "Интерес"],
      ["ϟ", "Злость"],
    ]),
    activities: [
      ...tags(
        [
          ["↟", "Прогулка"],
          ["◒", "Сон"],
          ["↗", "Спорт"],
        ],
        "Здоровье"
      ),
      ...tags(
        [
          ["◎", "Друзья"],
          ["⌂", "Семья"],
          ["□", "Работа"],
        ],
        "День"
      ),
      ...tags(
        [
          ["▤", "Чтение"],
          ["♪", "Музыка"],
          ["◩", "Кино"],
        ],
        "Для себя"
      ),
    ],
    templates: [
      {
        id: id(),
        name: "Три детали",
        text: "Что запомнилось?\n\nЧто я чувствую?\n\nЧто хочу сделать завтра?\n",
      },
    ],
  };
}
export const pad = (n) => String(n).padStart(2, "0");
export const today = (d = new Date()) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
export const clock = (d = new Date()) => pad(d.getHours()) + ":" + pad(d.getMinutes());
const date = (v) =>
  typeof v === "string" &&
  /^[1-9]\d{3}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const time = (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
function check(ok, msg = "Неверный формат дневника или превышен лимит.") {
  if (!ok) throw Error(msg);
}
function text(v, n, empty = false) {
  return typeof v === "string" && v.length <= n && (empty || v.trim().length > 0);
}
function list(a, n, test) {
  return Array.isArray(a) && a.length <= n && a.every(test);
}
function unique(a) {
  return new Set(a).size === a.length;
}
function catalogue(a, n, test) {
  check(
    list(a, n, (x) => typeof x?.id === "string" && /^[\w-]{1,90}$/.test(x.id) && test(x)) &&
      unique(a.map((x) => x.id))
  );
  return new Set(a.map((x) => x.id));
}
export function validate(db) {
  check(db?.version === 1 && ["paper", "ink", "system"].includes(db.theme));
  check(list(db.moods, 5, (m) => text(m.name, 24) && text(m.icon, 16, true)) && db.moods.length === 5);
  const tag = (t) => text(t.name, 48) && text(t.icon, 16);
  const feelings = catalogue(db.emotions, 300, tag),
    activities = catalogue(db.activities, 1000, (t) => tag(t) && text(t.group, 32));
  catalogue(db.templates, 100, (t) => text(t.name, 48) && text(t.text, 12000));
  check(list(db.reminders, 48, time) && unique(db.reminders));
  catalogue(
    db.goals,
    300,
    (g) =>
      activities.has(g.activity) &&
      ["day", "week", "month"].includes(g.period) &&
      date(g.start) &&
      Number.isInteger(g.target) &&
      g.target > 0 &&
      g.target <= { day: 1, week: 7, month: 28 }[g.period]
  );
  const refs = (l, ids) => list(l, 100, (x) => ids.has(x)) && unique(l);
  catalogue(
    db.entries,
    30000,
    (e) =>
      date(e.date) &&
      time(e.time) &&
      Number.isInteger(e.mood) &&
      e.mood >= 1 &&
      e.mood <= 5 &&
      typeof e.important === "boolean" &&
      text(e.note, 12000, true) &&
      refs(e.activities, activities) &&
      refs(e.emotions, feelings) &&
      list(e.media, 4, isMedia)
  );
  return db;
}

export function labels(db, e, key) {
  const ids = new Set(e[key]);
  return db[key]
    .filter((x) => ids.has(x.id))
    .map((x) => x.name)
    .join(" · ");
}
export function csv(db) {
  const cell = (v) => {
    const s = String(v);
    const vSafe = /^[\s\uFEFF]*[=\-+@＝＋－＠]|^[\t\r\n]/u.test(s) ? "'" + s : s;
    return '"' + vSafe.replaceAll('"', '""') + '"';
  };
  return (
    "\uFEFF" +
    [
      ["Дата", "Время", "Уровень", "Настроение", "Эмоции", "Занятия", "Важно", "Заметка", "Вложений"],
      ...db.entries.map((e) => [
        e.date,
        e.time,
        e.mood,
        db.moods[e.mood - 1].name,
        labels(db, e, "emotions"),
        labels(db, e, "activities"),
        e.important ? "Да" : "Нет",
        e.note,
        e.media.length,
      ]),
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n")
  );
}
