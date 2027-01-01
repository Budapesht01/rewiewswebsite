import { storagePanel } from "./space.js";
import { el, button, input, submit, hint, dialog, close, notify, download } from "./ui.js";
import { today, csv, validate } from "./model.js";
import { printDiary } from "./journal.js";
import { importDaylio } from "./daylio.js";
import { restore } from "./vault.js";
const names = {
  moods: "Настроения",
  emotions: "Эмоции",
  activities: "Занятия и группы",
  templates: "Шаблоны",
};
function edit(db, key, current, save) {
  const form = dialog(names[key]),
    mood = key === "moods";
  const name = input(form, "Название", "text", current?.name || "", {
    required: true,
    maxLength: mood ? 24 : 48,
  });
  let group, icon, body;
  if (key === "templates")
    body = input(form, "Текст", "textarea", current?.text || "", {
      required: true,
      maxLength: 12000,
      rows: 6,
    });
  else {
    icon = input(form, "Значок", "text", current?.icon ?? "◇", { required: !mood, maxLength: 16 });
    if (mood) hint(form, "Очистите значок, чтобы вернуть гравюру.");
    if (key === "activities") {
      group = input(form, "Группа", "text", current?.group || "", { required: true, maxLength: 32 });
      const list = el(form, "datalist");
      list.id = "groups";
      new Set(db.activities.map((x) => x.group)).forEach((g) => list.append(new Option(g, g)));
      group.setAttribute("list", "groups");
    }
  }
  const bar = el(form, "div", "actions");
  if (current && !mood) {
    const used =
      key !== "templates" &&
      (db.entries.some((e) => e[key].includes(current.id)) ||
        db.goals.some((g) => g.activity === current.id));
    if (used) hint(form, "Используется в дневнике. Можно переименовать.");
    else
      button(
        bar,
        "Удалить",
        async () => {
          if (
            confirm("Удалить из списка?") &&
            (await save({ ...db, [key]: db[key].filter((x) => x !== current) }))
          )
            close();
        },
        "danger"
      );
  }
  submit(bar, "Сохранить");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const item = {
      name: name.value.trim(),
      ...(mood ? {} : { id: current?.id || crypto.randomUUID() }),
      ...(body ? { text: body.value } : { icon: icon.value.trim() }),
      ...(group ? { group: group.value.trim() } : {}),
    };
    const items = current ? db[key].map((x) => (x === current ? item : x)) : [...db[key], item];
    if (await save({ ...db, [key]: items })) close();
  };
  name.focus();
}
function transfer(db, vault, save) {
  const form = dialog("Перенос записей");
  const source = input(form, "Формат", "select");
  source.add(new Option("Копия MEMORIA", "backup"));
  source.add(new Option("Daylio CSV", "daylio"));
  const detail = hint(form, "");
  const file = input(form, "Выбрать файл", "file", "", { required: true });
  const phrase = input(form, "Фраза копии", "password", "", { autocomplete: "off", maxLength: 256 });
  source.onchange = () => {
    const backup = source.value === "backup";
    file.value = "";
    file.accept = backup ? ".json" : ".csv";
    phrase.parentElement.hidden = !backup;
    phrase.required = backup;
    detail.textContent = backup
      ? "Восстановление заменит все записи и настройки. Сначала сохраните текущую копию."
      : "UTF-8 · 8 столбцов · до 8 МиБ. Только awful, bad, meh, good и rad. Без scales и вложений. После правок возможны дубли.";
  };
  source.onchange();
  const go = submit(form, "Проверить файл");
  form.onsubmit = async (e) => {
    e.preventDefault();
    go.disabled = true;
    const f = file.files[0];
    try {
      if (!f || f.size > 15 * 1024 * 1024) throw Error("Файл слишком большой.");
      const data = await f.text();
      let next, message;
      if (source.value === "backup") {
        next = await restore(data, phrase.value);
        message = "Заменить текущий дневник копией? Записей в копии — " + next.entries.length + ".";
      } else {
        const result = importDaylio(data, db);
        next = validate(result.db);
        message = "Добавить записей — " + result.added + ". Пропустить совпадений — " + result.skipped + ".";
      }
      if (form.isConnected && confirm(message) && (await save(next))) {
        close();
        notify("Записи перенесены");
      }
    } catch (err) {
      notify(err.message);
    } finally {
      go.disabled = false;
    }
  };
}
function confirmErase(vault, scope, backup, erased) {
  const both = scope === "both";
  const form = dialog(both ? "Удалить MEMORIA?" : "Очистить этот браузер?");
  const modal = form.closest("dialog");
  hint(
    form,
    both
      ? "Будут удалены записи, вложения, цели и настройки этого дневника на сервере и в этом браузере. На сервере останется только служебная отметка с номером версии и владельцем."
      : vault.account
        ? "Удалится только местная копия этого дневника. Изменения, которые ещё не отправлены, будут потеряны. Серверная версия останется без изменений."
        : "Это единственная копия гостевого дневника в этом браузере. Будут удалены записи, вложения, цели и настройки."
  );
  hint(
    form,
    "Аккаунт, личный архив, другие устройства и скачанные файлы сохранятся. Действие нельзя отменить."
  );
  const downloadCopy = button(form, "Скачать зашифрованную копию", backup);
  const word = input(form, "Введите УДАЛИТЬ для подтверждения", "text", "", {
    required: true,
    autocomplete: "off",
  });
  const controls = el(form, "div", "actions");
  const cancel = button(controls, "Отмена", close);
  const action = submit(controls, both ? "Удалить здесь и на сервере" : "Удалить с устройства");
  action.className = "danger";
  action.disabled = true;
  word.oninput = () => {
    action.disabled = word.value !== "УДАЛИТЬ";
  };
  const failure = el(form, "p", "hint");
  failure.setAttribute("role", "alert");
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (action.disabled || word.value !== "УДАЛИТЬ") return;
    const exit = modal.querySelector(".cross");
    const controls = [action, cancel, word, exit, downloadCopy];
    const onCancel = modal.oncancel;
    controls.forEach((x) => (x.disabled = true));
    modal.oncancel = (e) => e.preventDefault();
    try {
      await vault.erase(scope, word.value);
      if (form.isConnected) erased(vault.identity, both);
    } catch (err) {
      if (!form.isConnected) return;
      controls.forEach((x) => (x.disabled = false));
      modal.oncancel = onCancel;
      word.value = "";
      action.disabled = true;
      failure.textContent = err.message;
    }
  };
  word.focus();
}
export function settings(root, db, vault, save, lock, section, erased) {
  el(root, "h2", "", "Настройки");
  hint(root, vault.account ? "Хранилище аккаунта" : "Гостевой дневник · доступен только в этом браузере");
  const data = el(root, "div", "chips");
  const backup = async () => {
    try {
      const file = await vault.backup(db);
      if (root.contains(data)) download(file, "application/json", "memoria-" + today() + ".json");
    } catch {
      notify("Не удалось создать копию.");
    }
  };
  button(data, "Скачать копию", backup, "primary");
  if (!vault.detached) button(data, "Восстановить / Daylio", () => transfer(db, vault, save));
  hint(
    root,
    "Копия включает вложения и настройки. Для восстановления нужна фраза дневника. При очистке браузера гостевые записи пропадут."
  );
  if (vault.account) {
    button(root, "Сверить с сервером", lock);
    hint(
      root,
      "Дневник закроется. При открытии он загрузит последнюю версию. Изменения с устройства отправляются при сохранении и возвращении сети."
    );
    if (vault.detached) {
      hint(
        root,
        "Серверная версия удалена или заменена. Скачайте местную копию, затем удалите её из этого браузера. Она не будет отправлена."
      );
    } else if (vault.conflict) {
      const conflict = el(root, "div", "alert");
      el(conflict, "h3", "", "Версии разошлись");
      hint(
        conflict,
        "Автоматическая отправка остановлена. Скачайте копию перед выбором версии. Объединения нет."
      );
      const choose = async (local) => {
        if (
          !confirm(
            local
              ? "Заменить последнюю версию сервера этой локальной копией?"
              : "Заменить местные записи последней версией сервера?"
          )
        )
          return;
        try {
          await vault.resolve(local);
          lock();
        } catch {
          notify("Не удалось сверить версии. Проверьте подключение и фразу.");
        }
      };
      button(conflict, "Оставить местную", () => choose(true));
      button(conflict, "Загрузить с сервера", () => choose(false));
    }
  }
  const exports = el(root, "div", "chips");
  button(exports, "Экспорт CSV", () => {
    if (confirm("Скачать открытый текст записей без файлов?"))
      download(csv(db), "text/csv;charset=utf-8", "memoria-" + today() + ".csv");
  });
  button(exports, "Печать / PDF", () => {
    if (
      confirm("Распечатать все записи без вложений? Для PDF выберите «Сохранить как PDF» в диалоге печати.")
    )
      printDiary(db);
  });
  if (!vault.detached) storagePanel(root, db, save, backup);
  function eraseControls() {
    const box = el(root, "section", "erase-box");
    el(box, "h3", "", "Удаление MEMORIA");
    hint(box, "Скачайте копию, если хотите сохранить записи. Содержимое других разделов останется на месте.");
    const options = el(box, "div", "chips");
    button(
      options,
      vault.account ? "Очистить этот браузер" : "Удалить гостевой дневник",
      () => confirmErase(vault, "device", backup, erased),
      "danger erase-device"
    );
    if (vault.account && !vault.detached) {
      if (vault.conflict) hint(box, "Перед удалением на сервере разрешите конфликт версий.");
      else
        button(
          options,
          "Удалить здесь и на сервере",
          () => confirmErase(vault, "both", backup, erased),
          "danger erase-both"
        );
    }
  }
  if (vault.detached) {
    eraseControls();
    return;
  }
  const theme = input(root, "Тема", "select");
  for (const [id, title] of Object.entries({ paper: "Бумага", ink: "Графит", system: "Как на устройстве" }))
    theme.add(new Option(title, id));
  theme.value = db.theme;
  theme.onchange = async () => {
    if (!(await save({ ...db, theme: theme.value }))) theme.value = db.theme;
  };
  for (const [key, title] of Object.entries(names)) {
    const box = el(root, "details");
    box.open = section.key === key;
    el(box, "summary", "", title + " · " + db[key].length);
    box.ontoggle = () => {
      if (box.open && box.isConnected) section.key = key;
    };
    const chips = el(box, "div", "chips");
    db[key].forEach((item, i) =>
      button(
        chips,
        [key === "moods" ? i + 1 : null, item.icon, item.name, item.group ? "· " + item.group : ""]
          .filter(Boolean)
          .join(" "),
        () => edit(db, key, item, save)
      )
    );
    if (key !== "moods") button(chips, "+ Добавить", () => edit(db, key, null, save), "primary");
  }
  el(root, "h3", "", "Напоминания");
  hint(
    root,
    "Ежедневно по местному времени, пока дневник открыт и разблокирован. В фоне браузер может задержать сигнал. На закрытом устройстве напоминания не срабатывают."
  );
  for (const t of db.reminders)
    button(root, t + " ×", () =>
      save({ ...db, reminders: db.reminders.filter((x) => x !== t) })
    ).setAttribute("aria-label", "Убрать " + t);
  const form = el(root, "form", "row");
  const when = input(form, "Время", "time", "20:00", { required: true });
  submit(form, "Добавить");
  form.onsubmit = (e) => {
    e.preventDefault();
    if (db.reminders.includes(when.value)) return notify("Это время уже есть.");
    save({ ...db, reminders: [...db.reminders, when.value].sort() });
  };
  if (window.Notification && Notification.permission === "default")
    button(root, "Разрешить уведомления", async () => {
      try {
        const permission = await Notification.requestPermission();
        notify(permission === "granted" ? "Уведомления разрешены" : "Доступны напоминания внутри дневника.");
      } catch {
        notify("Доступны напоминания внутри дневника.");
      }
    });
  eraseControls();
}
