// Daylio's eight-column CSV profile is documented in docs/daylio.md.
const HEADER = "full_date,date,weekday,time,mood,activities,note_title,note";
const MOODS = ["awful", "bad", "meh", "good", "rad"];
const GROUP = "Daylio";

function fail(n, message) {
  throw new Error("Daylio · строка данных " + n + ". " + message);
}

// Yield one logical record at a time. Quoted notes can contain CRLF and commas.
function* rows(text) {
  let i = 0,
    n = 0;
  while (i < text.length) {
    const row = [];
    while (true) {
      if (row.length === 8) fail(n, "Больше восьми полей.");
      let value = "";
      if (text[i] === '"') {
        i++;
        while (true) {
          const end = text.indexOf('"', i);
          if (end < 0) fail(n, "Не закрыты кавычки.");
          value += text.slice(i, end);
          i = end + 1;
          if (text[i] !== '"') break;
          value += '"';
          i++;
          if (value.length > 12000) fail(n, "Поле слишком длинное.");
        }
      } else {
        const start = i;
        while (i < text.length && !/[",\r\n]/.test(text[i])) i++;
        value = text.slice(start, i);
      }
      if (value.length > 12000) fail(n, "Поле слишком длинное.");
      row.push(value);
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (i < text.length && text[i] !== "\r" && text[i] !== "\n") fail(n, "Проверьте кавычки.");
      if (text[i] === "\r") i++;
      if (text[i] === "\n") i++;
      break;
    }
    yield row;
    n++;
  }
}

function timeOfDay(value, n) {
  if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return value;
  const parts = /^(0?[1-9]|1[0-2]):([0-5]\d)\s(AM|PM)$/i.exec(value);
  if (!parts) fail(n, "Ожидается время ЧЧ:ММ или Ч:ММ AM/PM.");
  const hour = (Number(parts[1]) % 12) + (parts[3].toUpperCase() === "PM" ? 12 : 0);
  return String(hour).padStart(2, "0") + ":" + parts[2];
}

const key = ({ date, time, mood, activities, note }) =>
  JSON.stringify([date, time, mood, [...activities].sort(), note]);

export function importDaylio(csv, db) {
  if (
    typeof csv !== "string" ||
    csv.length > 8388608 ||
    new TextEncoder().encode(csv).length > 8388608 ||
    /[\0\uFFFD]/.test(csv)
  )
    throw new Error("Нужен файл CSV в UTF-8 размером до 8 МБ.");
  const input = rows(csv.replace(/^\uFEFF/, ""));
  const header = input.next().value;
  if (header?.length !== 8 || header.join(",") !== HEADER)
    throw new Error("Поддерживается только Daylio CSV с восемью столбцами без scales.");

  const entries = [...db.entries],
    activities = [...db.activities];
  const tags = new Map(activities.filter((a) => a.group === GROUP).map((a) => [a.name, a.id]));
  // Only consume matches already present before this import. Identical rows
  // in one file may represent separate events in the same minute.
  const available = new Map();
  for (const entry of entries) {
    if (entry.important || entry.media.length || entry.emotions.length) continue;
    const k = key(entry);
    available.set(k, (available.get(k) || 0) + 1);
  }
  let added = 0,
    skipped = 0,
    n = 0;
  for (const row of input) {
    n++;
    if (row.length !== 8) fail(n, "Ожидается восемь полей.");
    const [date, label, weekday, clock, feeling, raw, title, body] = row;
    const stamp = Date.parse(date + "T00:00:00Z");
    if (
      !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(stamp) ||
      new Date(stamp).toISOString().slice(0, 10) !== date ||
      !label.trim() ||
      !weekday.trim()
    )
      fail(n, "Проверьте дату ГГГГ-ММ-ДД и день недели.");
    const time = timeOfDay(clock, n);
    const mood = MOODS.indexOf(feeling.trim().toLowerCase()) + 1;
    if (!mood) fail(n, "Поддерживаются только awful, bad, meh, good и rad.");
    const note = [title, body].filter(Boolean).join("\n\n");
    if (note.length > 12000) fail(n, "Заголовок и текст вместе длиннее 12 000 знаков.");
    const names = raw ? raw.split("|").map((s) => s.trim()) : [];
    if (names.length > 100) fail(n, "Допустимо до 100 активностей в записи.");
    if (new Set(names).size !== names.length || names.some((s) => !s || s.length > 48 || /[\r\n]/.test(s)))
      fail(n, "Нужны разные названия активностей от 1 до 48 знаков.");
    const ids = names.map((name) => {
      if (!tags.has(name)) {
        if (activities.length >= 1000) fail(n, "В дневнике может быть до 1000 активностей.");
        const id = crypto.randomUUID();
        activities.push({ id, name, icon: "◇", group: GROUP });
        tags.set(name, id);
      }
      return tags.get(name);
    });
    const data = { date, time, mood, activities: ids, note };
    const k = key(data);
    if (available.get(k)) {
      available.set(k, available.get(k) - 1);
      skipped++;
    } else {
      if (entries.length >= 30000) fail(n, "В дневнике может быть до 30 000 записей.");
      entries.push({ ...data, id: crypto.randomUUID(), important: false, emotions: [], media: [] });
      added++;
    }
  }
  if (!n) throw new Error("В CSV нет записей.");
  return { db: { ...db, entries, activities }, added, skipped };
}
