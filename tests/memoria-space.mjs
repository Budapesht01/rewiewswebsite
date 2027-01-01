import assert from "node:assert/strict";
import { usage, describeBytes, withoutMedia, storagePanel } from "../memoria/space.js";
const a = "data:image/jpeg;base64,QQ==",
  b = "data:audio/webm;base64,Qg==";
const db = {
  entries: [
    { id: "a", note: 'Текст "🎞"\n', media: [a, b, a] },
    { id: "b", media: [b] },
  ],
  theme: "ink",
};
const before = structuredClone(db);
assert.deepEqual(usage(db), {
  bytes: Buffer.byteLength(JSON.stringify(db)),
  limit: 10485760,
  mediaBytes: 2 * (a.length + b.length),
  count: 4,
});
const after = withoutMedia(db, new Map([["a", new Set([1, 2])]]));
assert.deepEqual(after, { ...db, entries: [{ ...db.entries[0], media: [a] }, db.entries[1]] });
assert.deepEqual(db, before);
assert.equal(usage(after).count, 2);
assert.equal(describeBytes(10485760), "10 МиБ");
assert.equal(describeBytes(0), "0 Б");
assert.equal(describeBytes(1536), "1,5 КиБ");
console.log("MEMORIA space OK");

import { JSDOM } from "jsdom";
import { test } from "node:test";
test("Storage warning, private preview, cancelled and confirmed removal", async () => {
  const fixture = {
    entries: [{ id: "single", date: "2026-11-01", time: "09:00", note: "hidden fixture", media: [a, b] }],
    padding: " ".repeat(8400000),
  };
  const dom = new JSDOM("<main></main>");
  globalThis.document = dom.window.document;
  const root = document.querySelector("main");
  let saved = null,
    backups = 0;
  storagePanel(
    root,
    fixture,
    async (next) => {
      saved = next;
      return true;
    },
    async () => {
      backups++;
    }
  );
  assert(root.querySelector("strong").textContent.includes("Осталось"));
  const details = root.querySelector("details");
  details.open = true;
  details.ontoggle();
  assert(!root.textContent.includes("hidden fixture"));
  assert(!root.querySelector("img"));
  const preview = root.querySelector("button[aria-expanded]");
  preview.click();
  assert(root.querySelector("img"));
  preview.click();
  assert(!root.querySelector("img"));
  await details.querySelector("button").onclick();
  assert.equal(backups, 1);
  const remove = details.lastElementChild;
  assert(remove.disabled);
  root.querySelector("input").click();
  assert(!remove.disabled);
  globalThis.confirm = () => false;
  await remove.onclick();
  assert.equal(saved, null);
  globalThis.confirm = () => true;
  await remove.onclick();
  assert.deepEqual(saved.entries[0], { ...fixture.entries[0], media: [b] });
  assert(usage(saved).bytes < usage(fixture).bytes);
  dom.window.close();
});
