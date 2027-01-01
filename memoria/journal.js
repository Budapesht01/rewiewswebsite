import { usage, describeBytes } from "./space.js";
import { el, button, input, submit, hint, dialog, close, notify, face } from "./ui.js";
import { today, clock, labels } from "./model.js";
import { mediaEditor, showMedia } from "./media.js";
const dayLabel = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
function scale(parent, db, choose, selected) {
  const grid = el(parent, "div", "scale");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "Настроение");
  db.moods.forEach((m, i) => {
    const b = button(grid, "", () => {
      if (selected)
        for (const child of grid.children) child.setAttribute("aria-pressed", String(child === b));
      choose(i + 1);
    });
    if (selected) b.setAttribute("aria-pressed", String(selected === i + 1));
    face(b, m, i + 1);
    el(b, "span", "mood-label", m.name);
  });
}
function chips(parent, items, set) {
  const group = el(parent, "div", "chips");
  for (const item of items) {
    const b = button(group, item.icon + " " + item.name, () => {
      if (!set.delete(item.id)) set.add(item.id);
      b.setAttribute("aria-pressed", String(set.has(item.id)));
    });
    b.setAttribute("aria-pressed", String(set.has(item.id)));
  }
}
export function editor(db, save, old, day, level) {
  let mood = old?.mood || level,
    media;
  const form = dialog(old ? "Правка записи" : "Новая запись", () => media?.destroy());
  scale(form, db, (n) => (mood = n), mood);
  const row = el(form, "div", "pair");
  const date = input(row, "Дата", "date", old?.date || day || today(), {
    required: true,
    min: "1000-01-01",
    max: old?.date > today() ? old.date : today(),
  });
  const time = input(row, "Время", "time", old?.time || clock(), { required: true });
  const emotions = new Set(old?.emotions),
    activities = new Set(old?.activities);
  const star = el(form, "label", "star");
  const check = el(star, "input");
  check.type = "checkbox";
  check.checked = !!old?.important;
  star.append("Важный день");
  el(form, "h3", "", "Эмоции");
  chips(form, db.emotions, emotions);
  for (const group of new Set(db.activities.map((x) => x.group))) {
    el(form, "h3", "", group);
    chips(
      form,
      db.activities.filter((x) => x.group === group),
      activities
    );
  }
  const note = input(form, "Заметка", "textarea", old?.note || "", { rows: 4, maxLength: 12000 });
  if (db.templates.length) {
    const list = input(form, "Добавить текст", "select");
    list.add(new Option("Выбрать шаблон", ""));
    db.templates.forEach((t, i) => list.add(new Option(t.name, i)));
    list.onchange = () => {
      if (list.value === "") return;
      const content = [note.value, db.templates[list.value].text].filter(Boolean).join("\n");
      if (content.length <= 12000) {
        note.value = content;
        note.focus();
      } else notify("В заметке не больше 12 000 знаков.");
      list.value = "";
    };
  }
  el(form, "h3", "", "Вложения");
  const { bytes, limit } = usage(db);
  const free = hint(form, "");
  const oldSize = JSON.stringify(old?.media || []).length;
  media = mediaEditor(el(form, "div"), old?.media, notify, (values) => {
    const left = limit - bytes + oldSize - JSON.stringify(values).length;
    free.textContent =
      left <= 0
        ? "Места не хватает. Уберите вложение или освободите место в настройках."
        : "До учёта правок текста свободно около " +
          describeBytes(left) +
          (left < limit * 0.2 ? ". В настройках можно удалить тяжёлые вложения." : "");
  });
  const bar = el(form, "div", "actions");
  if (old)
    button(
      bar,
      "Удалить",
      async () => {
        if (
          confirm("Удалить запись вместе с вложениями?") &&
          (await save({ ...db, entries: db.entries.filter((x) => x.id !== old.id) }))
        ) {
          close();
          notify("Запись удалена");
        }
      },
      "danger"
    );
  const ok = submit(bar, "Сохранить");
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (ok.disabled) return;
    ok.disabled = true;
    try {
      const next = {
        id: old?.id || crypto.randomUUID(),
        date: date.value,
        time: time.value,
        mood,
        important: check.checked,
        activities: [...activities],
        emotions: [...emotions],
        note: note.value,
        media: media.read(),
      };
      if (await save({ ...db, entries: [next, ...db.entries.filter((x) => x.id !== next.id)] })) {
        close();
        notify("Запись сохранена");
      }
    } catch (err) {
      notify(err.message);
    } finally {
      ok.disabled = false;
    }
  };
}
function entry(parent, db, e, edit) {
  const row = el(parent, "article", "entry");
  const m = db.moods[e.mood - 1];
  const head = el(row, "div", "row");
  face(head, m, e.mood);
  const box = el(head, "div", "meta");
  el(box, "strong", "", m.name);
  el(box, "div", "hint", e.time + (e.important ? " · ★ Важный день" : ""));
  if (edit)
    button(head, "Править", edit, "edit").setAttribute(
      "aria-label",
      "Править запись за " + dayLabel(e.date) + " в " + e.time
    );
  const tags = [labels(db, e, "emotions"), labels(db, e, "activities")].filter(Boolean).join("  /  ");
  if (tags) el(row, "p", "tags", tags);
  if (e.note) el(row, "p", "note", e.note);
  if (edit) showMedia(row, e.media);
  else if (e.media.length) hint(row, "Вложений · " + e.media.length);
}
export function printDiary(db) {
  const out = document.querySelector("#print");
  out.replaceChildren();
  el(out, "h1", "", "MEMORIA");
  for (const e of ordered(db)) {
    el(out, "h3", "", dayLabel(e.date));
    entry(out, db, e);
  }
  window.print();
}
window.addEventListener("afterprint", () => document.querySelector("#print").replaceChildren());
const ordered = (db) => [...db.entries].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
export function journal(root, db, save, filter) {
  const date = filter.date || today();
  const intro = el(root, "div", "intro");
  el(intro, "div", "folio", dayLabel(date));
  el(intro, "h2", "", date === today() ? "Как вы сейчас?" : "Как прошёл день?");
  scale(intro, db, (n) => editor(db, save, null, date, n));
  const section = el(root, "section", "journal");
  const title = el(section, "div", "row between");
  el(title, "h3", "", "Записи");
  const star = button(title, "★ Важные", () => {
    filter.star = !filter.star;
    refresh();
  });
  const inputs = el(section, "div", "filters");
  const search = input(inputs, "Поиск", "search", filter.q || "", { placeholder: "Слово или занятие" });
  const selected = input(inputs, "День", "date", filter.date || "", { max: today(), min: "1000-01-01" });
  const reset = button(section, "Все записи", () => {
    filter.date = filter.q = "";
    filter.star = false;
    journalRefresh();
  });
  function journalRefresh() {
    root.replaceChildren();
    journal(root, db, save, filter);
  }
  const count = el(section, "p", "hint");
  count.setAttribute("role", "status");
  const results = el(section, "div");
  let limit = 30;
  const items = ordered(db);
  const searchable = items.map((e) =>
    [e.note, e.date, db.moods[e.mood - 1].name, labels(db, e, "activities"), labels(db, e, "emotions")]
      .join(" ")
      .toLowerCase()
  );
  function refresh() {
    const q = (filter.q || "").trim().toLowerCase();
    const matches = items.filter(
      (e, i) =>
        (!filter.star || e.important) && (!filter.date || e.date === filter.date) && searchable[i].includes(q)
    );
    star.setAttribute("aria-pressed", String(!!filter.star));
    reset.hidden = !(filter.star || filter.date || filter.q);
    results.replaceChildren();
    count.textContent = !items.length
      ? "Выберите настроение, чтобы оставить первую запись."
      : matches.length
        ? "Найдено · " + matches.length
        : "По этому запросу записей нет.";
    let last = "";
    for (const e of matches.slice(0, limit)) {
      if (last !== e.date) {
        last = e.date;
        el(results, "h4", "folio", dayLabel(last));
      }
      entry(results, db, e, () => editor(db, save, e));
    }
    if (matches.length > limit)
      button(results, "Ещё записи", () => {
        limit += 30;
        refresh();
      });
  }
  search.oninput = () => {
    filter.q = search.value;
    limit = 30;
    refresh();
  };
  selected.onchange = () => {
    if (selected.validity.valid) {
      filter.date = selected.value;
      journalRefresh();
    }
  };
  refresh();
}
