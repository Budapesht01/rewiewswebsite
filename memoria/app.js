import { initial, today, clock } from "./model.js";
import { connect, token } from "./vault.js";
import { journal } from "./journal.js";
import { insights } from "./insights.js";
import { settings } from "./settings.js";
import { el, button, input, submit, hint, notify, close } from "./ui.js";

const $ = (s) => document.querySelector(s);
const content = $("#content"),
  nav = $("#nav"),
  lock = $("#lock"),
  state = $("#state");
let session,
  db,
  filter = {},
  section = {},
  page = "journal",
  generation = 0,
  writing = false,
  lastInteraction = Date.now(),
  alarm = "",
  lastToken;
const names = {
  journal: "Дневник",
  calendar: "Календарь",
  stats: "Статистика",
  goals: "Цели",
  settings: "Настройки",
};
const icons = {
  journal: "M4 3h16v18H4z M8 3v18 M11 8h6 M11 12h4",
  calendar: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M7 14h2 M14 14h2 M7 17h2",
  stats: "M3 3v18h18 M7 17v-6 M12 17V5 M17 17V9",
  goals: "M12 2a10 10 0 1 0 10 10 M12 7a5 5 0 1 0 5 5 M12 12 21 3 M16 3h5v5",
  settings: "M3 6h6 M13 6h8 M3 12h11 M18 12h3 M3 18h3 M10 18h11 M9 4v4h4V4z M14 10v4h4v-4z M6 16v4h4v-4z",
};
const dark = matchMedia("(prefers-color-scheme: dark)");
function theme() {
  const choice = db?.theme || "paper";
  document.documentElement.dataset.theme = choice === "system" ? (dark.matches ? "ink" : "paper") : choice;
}
dark.addEventListener("change", theme);
function clear() {
  generation++;
  session?.close();
  session = null;
  db = null;
  writing = false;
  filter = {};
  section = {};
  page = "journal";
  alarm = "";
  if ($("#modal").open) close();
  document.body.classList.remove("opened");
  content.replaceChildren();
  nav.replaceChildren();
  state.replaceChildren();
  $("#print").replaceChildren();
  $("#notice").textContent = "";
  nav.hidden = lock.hidden = true;
  theme();
}
function login(error) {
  clear();
  const seq = generation;
  el(content, "h2", "", "Вход в THE ARCHIVE");
  if (error) hint(content, error);
  const form = el(content, "form", "login");
  const email = input(form, "Почта", "email", "", { required: true, autocomplete: "username" });
  const pass = input(form, "Пароль аккаунта", "password", "", {
    required: true,
    autocomplete: "current-password",
  });
  const ok = submit(form, "Войти");
  form.onsubmit = async (e) => {
    e.preventDefault();
    ok.disabled = true;
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.value, password: pass.value }),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (seq !== generation || !data.token) return;
      localStorage.setItem("rated_token", data.token);
      boot();
    } catch {
      notify("Проверьте почту, пароль и подключение.");
    } finally {
      ok.disabled = false;
    }
  };
  button(content, "К выбору дневника", () => boot());
  email.focus();
}
// Invalidate other open tabs of this diary without broadcasting any diary content.
const changes = window.BroadcastChannel ? new window.BroadcastChannel("memoria-erased") : null;
function erased(who, both = false, otherTab = false) {
  if (session?.identity !== who) return;
  const guest = !session.account;
  clear();
  state.textContent = "Закрыто";
  el(
    content,
    "h2",
    "",
    otherTab ? "Копия удалена в другой вкладке" : both ? "Дневник удалён" : "Местная копия удалена"
  );
  hint(
    content,
    guest
      ? "Гостевой дневник удалён из этого браузера."
      : both
        ? "Записи удалены из этого браузера и с сервера. Проверьте другие устройства и скачанные копии."
        : "Серверная версия не менялась. При следующем входе она снова станет доступна, если есть на сервере."
  );
  button(content, "К началу MEMORIA", () => boot(guest));
  if (!otherTab) changes?.postMessage({ who, both });
}
if (changes)
  changes.onmessage = (e) => {
    if (e.data?.who) erased(e.data.who, e.data.both, true);
  };
async function boot(guest = false) {
  clear();
  const seq = generation;
  try {
    if (!globalThis.crypto?.subtle || !window.indexedDB)
      throw Error("Нужны HTTPS, Web Crypto и доступ к хранилищу браузера.");
    lastToken = token();
    const account = !!lastToken && !guest;
    state.textContent = "Открываем картотеку…";
    const vault = await connect(account, (text, conflict, expired) => {
      if (generation !== seq) return;
      if (expired) {
        login("Сеанс истёк. Локальная копия сохранена.");
        return;
      }
      state.textContent = text;
      if (conflict && page === "settings" && !$("#modal").open) render();
    });
    if (seq !== generation) return;
    session = vault;
    state.textContent = account ? "Личный дневник · аккаунт" : "Гостевой дневник · только этот браузер";
    const card = el(content, "section", "gate");
    el(card, "div", "folio", vault.exists ? "Личный доступ" : "Дневник настроения");
    el(card, "h2", "", vault.exists ? "Открыть дневник" : "Начать дневник");
    if (vault.detached)
      hint(
        card,
        "На сервере дневник удалён или заменён. Откройте старую местную копию, чтобы скачать или удалить её. Отправка остановлена."
      );
    if (!account) {
      if (lastToken) button(card, "К дневнику аккаунта", () => boot());
      else {
        hint(
          card,
          "Для доступа с нескольких устройств войдите в THE ARCHIVE. Гостевой дневник хранится отдельно на этом устройстве."
        );
        button(card, "Войти в THE ARCHIVE", () => login(), "primary");
      }
    }
    const form = el(card, "form", "unlock");
    const opts = { required: true, minLength: 12, maxLength: 256, autocomplete: "off" };
    const phrase = input(
      form,
      vault.exists ? "Секретная фраза" : "Придумайте секретную фразу",
      "password",
      "",
      opts
    );
    let repeat;
    if (!vault.exists) {
      hint(
        form,
        "От 12 знаков. Используйте отдельную длинную фразу и сохраните её. Без неё доступ к записям восстановить нельзя."
      );
      repeat = input(form, "Повторите фразу", "password", "", opts);
    }
    const ok = submit(
      form,
      vault.exists ? "Открыть" : account ? "Создать дневник" : "Создать гостевой дневник"
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (ok.disabled) return;
      if (phrase.value.trim().length < 12) return notify("Нужно хотя бы 12 знаков.");
      if (repeat && phrase.value !== repeat.value) return notify("Фразы не совпадают.");
      ok.disabled = true;
      try {
        const unlocked = await vault.unlock(phrase.value);
        const next = unlocked || initial();
        if (!unlocked) await vault.save(next);
        if (seq !== generation) return;
        db = next;
        form.reset();
        lastInteraction = Date.now();
        document.body.classList.add("opened");
        nav.hidden = lock.hidden = false;
        for (const [id, title] of Object.entries(names)) {
          const b = button(nav, title, () => go(id));
          b.dataset.page = id;
          const glyph = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          glyph.setAttribute("viewBox", "0 0 24 24");
          glyph.setAttribute("aria-hidden", "true");
          const path = document.createElementNS(glyph.namespaceURI, "path");
          path.setAttribute("d", icons[id]);
          glyph.append(path);
          b.prepend(glyph);
        }
        go(vault.detached ? "settings" : "journal");
        sync();
      } catch (err) {
        if (seq === generation) notify(err.message);
      } finally {
        ok.disabled = false;
      }
    };
    if (account) {
      const links = el(card, "div", "chips");
      button(links, "Открыть гостевой режим", () => boot(true));
      button(links, "Сменить аккаунт", () => login());
    }
    hint(card, "Дневник закроется после пяти минут бездействия.");
  } catch (err) {
    if (seq !== generation) return;
    state.textContent = "Закрыто";
    hint(content, err.message);
    button(content, "Повторить", () => boot());
    button(content, "Войти снова", () => login());
    if (!guest) button(content, "Гостевой режим", () => boot(true));
  }
}
function sync() {
  if (db) session.sync().catch(() => {});
}
function relock() {
  return boot(session && !session.account);
}
function go(to, keepFilter = false) {
  page = to;
  if (to === "journal" && !keepFilter) filter = {};
  render();
  content.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function openDay(day) {
  filter = { date: day };
  go("journal", true);
}
function render() {
  if (!db) return;
  theme();
  content.replaceChildren();
  for (const b of nav.children) {
    if (b.dataset.page === page) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  const current = db;
  const persist = (next) => save(current, next);
  if (page === "journal") journal(content, db, persist, filter);
  else if (page === "settings") settings(content, db, session, persist, relock, section, erased);
  else insights(content, page, db, { save: persist, openDay, notify });
}
async function save(current, next) {
  if (writing || !db || current !== db) {
    notify("Изменения уже обрабатываются. Повторите ещё раз.");
    return false;
  }
  const seq = generation;
  writing = true;
  try {
    await session.save(next);
    if (seq !== generation) return false;
    db = next;
    render();
    sync();
    return true;
  } catch (error) {
    if (seq === generation) notify(error.message);
    return false;
  } finally {
    if (seq === generation) writing = false;
  }
}
lock.onclick = () => relock();
window.addEventListener("storage", (e) => {
  if (!e.key || e.key === "rated_token") boot();
});
window.addEventListener("pagehide", clear);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) boot();
});
window.addEventListener("offline", () => {
  if (db && session.account) state.textContent = "Без сети · изменения остаются на устройстве";
});
let warned = false;
function checkLock() {
  if (!db) return;
  if (token() !== lastToken) {
    boot();
    return;
  }
  const idle = Date.now() - lastInteraction;
  if (idle < 260000) warned = false;
  else if (idle >= 300000) relock();
  else if (!warned) {
    warned = true;
    notify("Скоро дневник закроется. Сохраните изменения или коснитесь экрана.");
  }
}
for (const type of ["pointerdown", "keydown", "input", "scroll"])
  window.addEventListener(
    type,
    () => {
      checkLock();
      lastInteraction = Date.now();
    },
    { passive: true }
  );
document.addEventListener("visibilitychange", checkLock);
window.addEventListener("online", sync);
setInterval(() => {
  checkLock();
  if (!db) return;
  const time = clock(),
    id = today() + time;
  if (db.reminders.includes(time) && alarm !== id) {
    alarm = id;
    notify("Время для записи в MEMORIA.");
    if (window.Notification && Notification.permission === "granted")
      navigator.serviceWorker
        ?.getRegistration()
        .then((r) => r?.showNotification("MEMORIA", { body: "Время для записи", tag: "memoria" }))
        .catch(() => {});
  }
}, 12000);
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js", { scope: "./" })
    .catch(() => notify("Не удалось сохранить приложение для работы без сети."));
boot();
