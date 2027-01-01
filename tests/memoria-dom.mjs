// Nonvisual DOM integration tests. No production service, personal entries or real browser profile.
import { JSDOM } from "jsdom";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
import { test } from "node:test";
import { initial, csv, today } from "../memoria/model.js";
import { connect, restore } from "../memoria/vault.js";
const page = new JSDOM(readFileSync("memoria/index.html", "utf-8"), {
  url: "https://example.invalid/memoria/",
});
const w = page.window;
Object.assign(globalThis, {
  window: w,
  document: w.document,
  Option: w.Option,
  localStorage: w.localStorage,
  matchMedia: () => ({ addEventListener() {} }),
  indexedDB,
  IDBKeyRange,
  confirm: () => true,
});
Object.assign(w, { scrollTo() {}, indexedDB });
Object.defineProperty(w, "crypto", { value: crypto });
w.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
w.HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
globalThis.setInterval = () => {};
const one = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const click = (s) => {
  assert(one(s), s);
  one(s).click();
};
async function until(fn) {
  for (let i = 0; i < 200; i++) {
    if (fn()) return;
    await wait(10);
  }
  throw Error(
    "Timed out: " + fn.toString() + " " + one("#notice").textContent + " " + one(".feedback")?.textContent
  );
}
let offline = false,
  calls = 0;
const server = {},
  sent = [];
globalThis.fetch = async (url, { method, headers, body }) => {
  calls++;
  if (offline) throw TypeError("offline");
  assert.equal(url, "/api/memoria");
  const owner = headers.Authorization.slice(7);
  if (method === "GET") return Response.json({ owner, snapshot: server[owner] || null });
  const b = JSON.parse(body);
  sent.push(b);
  if (b.revision !== (server[owner]?.revision || 0)) return new Response(null, { status: 409 });
  server[owner] = { ...b, revision: b.revision + 1 };
  return Response.json({ revision: b.revision + 1 });
};
const phrase = "ONLY DEMO 12345",
  note = 'QA — <b id="privacy-test">Test</b>';
test("Guest journal • create twice, edit, search, views, delete, lock, reopen", async () => {
  await import("../memoria/app.js");
  await until(() => one(".unlock"));
  for (const f of all(".unlock input")) f.value = phrase;
  click(".unlock button");
  await until(() => one(".scale"));
  for (const n of [4, 5]) {
    click("main .scale button:nth-child(" + n + ")");
    assert(one("dialog").open);
    click("dialog .star input");
    click("dialog .chips button");
    click("dialog .chips:nth-of-type(4) button");
    one("dialog textarea").value = note + n;
    click("dialog button[type=submit]");
    await until(() => !one("dialog").open);
  }
  assert.equal(all(".entry").length, 2);
  assert.equal(one("#privacy-test"), null);
  click(".edit");
  one("dialog textarea").value = "Edited";
  click("dialog button[type=submit]");
  await until(() => !one("dialog").open);
  const s = one("[type=search]");
  s.value = "edited";
  s.oninput();
  assert.equal(all(".entry").length, 1);
  click("[data-page=calendar]");
  assert.equal(all(".i-pixels-row").length, 12);
  click(".i-day[aria-current]");
  assert.equal(all(".entry").length, 2);
  click("[data-page=stats]");
  for (const period of ["week", "month", "year"]) {
    click("[data-period=" + period + "]");
    assert.equal(one(".i-metric:last-child b").textContent, "2");
  }
  click("[data-page=goals]");
  click(".i-add");
  await until(() => one(".i-goal"));
  click("[data-page=settings]");
  click("details:nth-of-type(2) .primary");
  const [name, icon] = all("dialog input");
  name.value = "Тест";
  icon.value = "◎";
  click("dialog button[type=submit]");
  await until(() => !one("dialog").open);
  assert(one("main").textContent.includes("◎ Тест"));
  click("[data-page=journal]");
  click(".edit");
  click("dialog .danger");
  await until(() => all(".entry").length === 1);
  click("#lock");
  await until(() => one(".unlock"));
  assert(!document.body.textContent.includes(note));
  one(".unlock input").value = phrase;
  click(".unlock button");
  await until(() => one(".entry"));
  assert.equal(all(".entry").length, 1);
  assert.equal(calls, 0);
  click("#lock");
  await until(() => one(".unlock"));
});
test("Guest clear • backup offered, cancel, typed confirmation, no calls or unrelated changes", async () => {
  localStorage.setItem("ta.personal.v1", "synthetic-month");
  one(".unlock input").value = phrase;
  click(".unlock button");
  await until(() => one(".entry"));
  click("[data-page=settings]");
  click(".erase-device");
  assert(one("dialog").textContent.includes("Скачать зашифрованную копию"));
  assert.equal(one("dialog button[type=submit]").disabled, true);
  click(".cross");
  assert(!one("dialog").open);
  click(".erase-device");
  const field = one("dialog input");
  field.value = "НЕТ";
  field.oninput();
  assert(one("dialog button[type=submit]").disabled);
  field.value = "УДАЛИТЬ";
  field.oninput();
  click("dialog button[type=submit]");
  await until(() => !one("dialog").open);
  assert(!document.body.textContent.includes(note));
  assert.equal((await connect(false, () => {})).exists, false);
  assert.equal(localStorage.getItem("ta.personal.v1"), "synthetic-month");
  assert.equal(calls, 0);
});
test("Encrypted account, backup, reload offline, reconnect, second tab, conflict and account switch", async () => {
  const A = "a".repeat(24),
    B = "b".repeat(24);
  localStorage.rated_token = A;
  const data = initial();
  data.entries.push({
    id: "demo",
    date: today(),
    time: "08:16",
    mood: 3,
    note,
    media: ["data:image/jpeg;base64,AAAA"],
    important: false,
    activities: [],
    emotions: [],
  });
  const open = () => connect(true, () => {});
  const a = await open();
  await a.unlock(phrase);
  await a.save(data);
  await a.sync();
  const exported = await a.backup(data);
  assert(!exported.includes(note));
  assert.deepEqual(await restore(exported, phrase), data);
  await assert.rejects(restore(exported, "incorrect phrase"));
  const bad = JSON.parse(exported);
  bad.iv = "Z".repeat(16);
  await assert.rejects(restore(JSON.stringify(bad), phrase));
  assert(!JSON.stringify(sent).includes(note));
  assert(!JSON.stringify(localStorage).includes(note));
  offline = true;
  const cached = await open();
  await assert.rejects(cached.unlock("wrong phrase"));
  assert.deepEqual(await cached.unlock(phrase), data);
  data.entries[0].note = "=SUM(A1)";
  assert(csv(data).includes("'=SUM(A1)"));
  await cached.save(data);
  await cached.sync();
  assert.equal(server[A].revision, 1);
  await assert.rejects(a.save(data)); // stale tab
  offline = false;
  await cached.sync();
  assert.equal(server[A].revision, 2);
  server[A].revision++;
  await cached.save(data);
  await cached.sync();
  assert(cached.conflict);
  await cached.resolve(false);
  localStorage.rated_token = B;
  await assert.rejects(cached.save(data));
  const b = await open();
  assert(!b.exists);
  server[B] = server[A];
  const other = await open();
  await assert.rejects(other.unlock(phrase)); // bound to owner
  delete server[B];
  await b.unlock(phrase);
  await b.save(initial());
  await b.sync();
  assert.equal(server[B].revision, 1);
  assert.notEqual(server[A].ciphertext, server[B].ciphertext);
});
test("No local loss on unconfirmed delete, stale tab and unsent changes • selective purge", async () => {
  const A = "a".repeat(24),
    B = "b".repeat(24);
  localStorage.rated_token = A;
  const a = await connect(true, () => {});
  const data = await a.unlock(phrase);
  const stale = await connect(true, () => {});
  await stale.unlock(phrase);
  offline = true;
  await assert.rejects(a.erase("both", "УДАЛИТЬ"), /Нет подтверждения/);
  assert.deepEqual(await (await connect(true, () => {})).unlock(phrase), data);
  await a.save(data);
  await assert.rejects(stale.erase("device", "УДАЛИТЬ"), /другой вкладке/);
  await assert.rejects(a.erase("both", "УДАЛИТЬ"), /Сначала сверьте/);
  const guest = await connect(false, () => {});
  await guest.unlock(phrase);
  await guest.save(initial());
  await a.erase("device", "УДАЛИТЬ");
  await assert.rejects(
    connect(true, () => {}),
    /первого входа/
  );
  assert.equal(localStorage.rated_token, A);
  assert((await connect(false, () => {})).exists);
  localStorage.rated_token = B;
  assert((await connect(true, () => {})).exists);
  offline = false;
});
test("Service worker only caches static shell URLs and all files exist", async () => {
  const code = readFileSync("memoria/sw.js", "utf-8");
  const { runInNewContext } = await import("node:vm");
  const shell = [],
    handlers = {},
    deleted = [];
  const scope = "https://example.invalid/memoria/";
  const self = {
    registration: { scope },
    clients: { claim() {} },
    addEventListener: (event, fn) => (handlers[event] = fn),
  };
  const caches = {
    open: async () => ({ addAll: async (paths) => shell.push(...paths), match: async () => "cached" }),
    keys: async () => ["archive-memoria-v2", "archive-memoria-previous", "other-wing"],
    delete: async (k) => deleted.push(k),
  };
  runInNewContext(code, { URL, self, caches });
  let pending;
  for (const event of ["install", "activate"]) {
    handlers[event]({ waitUntil: (promise) => (pending = promise) });
    await pending;
  }
  assert.deepEqual(deleted, ["archive-memoria-previous"]);
  assert(shell.includes("./") && shell.includes("vault.js"));
  async function intercept(url, options) {
    let result = null;
    handlers.fetch({
      request: new Request(new URL(url, scope), options),
      respondWith: (value) => (result = value),
    });
    return result;
  }
  assert.equal(await intercept("./"), "cached");
  assert.equal(await intercept("/api/memoria"), null);
  assert.equal(await intercept("/api/auth/login"), null);
  assert.equal(await intercept("/personal-wing.html"), null);
  assert.equal(await intercept("./?q=testing"), null);
  assert.equal(await intercept("./", { headers: { Authorization: "Bearer sample" } }), null);
  assert.equal(await intercept("./", { method: "POST" }), null);
  for (const file of shell) {
    assert(!file.includes("api"));
    assert(!file.includes(".."));
    assert(readFileSync("memoria/" + (file === "./" ? "index.html" : file)).length > 0);
  }
});
