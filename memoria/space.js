import { showMedia } from "./media.js";
const limit = 10 * 1024 * 1024;

export function usage(db) {
  const bytes = new TextEncoder().encode(JSON.stringify(db)).byteLength;
  let mediaBytes = 0,
    count = 0;
  // Validated media are ASCII data URLs. Count their encoded payload including the prefix.
  for (const entry of db.entries)
    for (const url of entry.media) {
      mediaBytes += url.length;
      count++;
    }
  return { bytes, limit, mediaBytes, count };
}

export function describeBytes(n) {
  const i = n >= 1048576 ? 2 : n >= 1024 ? 1 : 0;
  return (n / 1024 ** i).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + " " + ["Б", "КиБ", "МиБ"][i];
}

export function withoutMedia(db, selected) {
  const entries = db.entries.map((entry) =>
    selected.has(entry.id)
      ? { ...entry, media: entry.media.filter((_, i) => !selected.get(entry.id).has(i)) }
      : entry
  );
  return { ...db, entries };
}

export function storagePanel(root, db, save, backup) {
  function add(parent, tag, title = "", action) {
    const node = document.createElement(tag);
    node.textContent = title;
    if (action) {
      node.type = "button";
      node.onclick = action;
    }
    parent.append(node);
    return node;
  }
  const { bytes, mediaBytes, count } = usage(db);
  const panel = add(root, "section");
  panel.className = "space-panel";
  add(panel, "h3", "Память дневника");
  add(panel, "p", bytes.toLocaleString("ru-RU") + " Б из " + describeBytes(limit));
  const bar = add(panel, "progress");
  bar.max = limit;
  bar.value = bytes;
  bar.setAttribute("aria-label", "Заполненность дневника");
  if (bytes >= 0.8 * limit) {
    add(
      panel,
      "strong",
      bytes >= limit
        ? "Лимит достигнут. Освободите место перед сохранением."
        : "Осталось " + describeBytes(limit - bytes) + ". Скачайте копию и удалите ненужные вложения."
    );
  }
  if (!count) return;
  const details = add(panel, "details");
  add(details, "summary", "Вложения · " + count + " · " + describeBytes(mediaBytes));
  add(details, "p", "Размер указан после кодирования. Перед удалением сохраните копию дневника.").className =
    "hint";
  const copy = add(details, "button", "Скачать зашифрованную копию", async () => {
    copy.disabled = true;
    try {
      await backup();
    } finally {
      copy.disabled = false;
    }
  });
  const selected = new Map();
  const files = db.entries
    .flatMap((entry) => entry.media.map((url, i) => ({ entry, i, url })))
    .sort((a, b) => b.url.length - a.url.length);
  const list = add(details, "div");
  let next = 0,
    total = 0;
  function show() {
    const end = Math.min(next + 40, files.length);
    for (; next < end; next++) {
      const { entry, i, url } = files[next];
      const label = add(list, "label");
      const check = add(label, "input");
      check.type = "checkbox";
      const type = url.startsWith("data:image/") ? "Фото" : "Аудио";
      add(label, "span", entry.date + " · " + entry.time + " · " + type + " №" + (i + 1));
      add(label, "small", describeBytes(url.length));
      const preview = add(list, "div");
      const toggle = add(preview, "button", "Посмотреть", () => {
        const opening = toggle.getAttribute("aria-expanded") === "false";
        toggle.setAttribute("aria-expanded", String(opening));
        toggle.textContent = opening ? "Скрыть" : "Посмотреть";
        body.replaceChildren();
        if (opening) showMedia(body, [url]);
      });
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Просмотр · " + label.textContent);
      const body = add(preview, "div");
      check.onchange = () => {
        if (!selected.has(entry.id)) selected.set(entry.id, new Set());
        const indices = selected.get(entry.id);
        if (check.checked) indices.add(i);
        else indices.delete(i);
        total += check.checked ? 1 : -1;
        remove.disabled = !total;
        remove.textContent = "Удалить выбранные · " + total;
      };
    }
    more.hidden = next === files.length;
  }
  const more = add(details, "button", "Показать ещё", show);
  const remove = add(details, "button", "Удалить выбранные · 0", async () => {
    if (
      !total ||
      !confirm(
        "Удалить выбранные вложения (" +
          total +
          ")? Текст останется. Для восстановления понадобится копия дневника."
      )
    )
      return;
    remove.disabled = true;
    try {
      await save(withoutMedia(db, selected));
    } finally {
      remove.disabled = !total;
    }
  });
  remove.disabled = true;
  details.ontoggle = () => {
    if (details.open && !next) show();
  };
}
