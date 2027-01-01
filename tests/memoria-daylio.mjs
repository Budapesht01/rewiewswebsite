import assert from "node:assert/strict";
import { importDaylio } from "../memoria/daylio.js";

// Synthetic fixtures only.
const head = "full_date,date,weekday,time,mood,activities,note_title,note\r\n";
const row = '2024-02-29,29 Feb,Thursday,12:04 AM,good,a | b,Title,"line 1,\r\n""line 2"""';
const initial = { entries: [], activities: [], theme: "example" };
const snapshot = structuredClone(initial);
const source = "\uFEFF" + head + row + "\r\n" + row + "\n";
const result = importDaylio(source, initial);
assert.deepEqual(initial, snapshot);
assert.equal(result.added, 2);
assert.equal(result.skipped, 0);
const { db } = result;
assert.equal(db.theme, initial.theme);
assert.deepEqual(
  db.activities.map((a) => a.name),
  ["a", "b"]
);
assert.deepEqual(
  db.entries[0].activities,
  db.activities.map((a) => a.id)
);
assert.equal(db.entries[0].time, "00:04");
assert.equal(db.entries[0].note, 'Title\n\nline 1,\r\n"line 2"');
assert.notEqual(db.entries[0].id, db.entries[1].id);
assert.deepEqual(importDaylio(source, db), { db, added: 0, skipped: 2 });

for (const [index, mood] of ["awful", "bad", "meh", "good", "rad"].entries()) {
  const csv = head + "2025-01-01,01 Jan,Wednesday,12:00 PM," + mood + ",,,";
  const entry = importDaylio(csv, initial).db.entries[0];
  assert.equal(entry.mood, index + 1);
  assert.equal(entry.time, "12:00");
  assert.deepEqual(entry.activities, []);
  assert.equal(importDaylio(csv.replace("12:00 PM", "23:59"), initial).db.entries[0].time, "23:59");
}

for (const malformed of [
  "",
  head,
  head.replace("note,", "extra,") + row + ",extra",
  head.replace("time", "x") + row,
  head + row + "\n" + row.replace("good", "custom"),
  head + row.replace("2024", "2023"),
  head + row.replace("12:04 AM", "24:00"),
  head + row.slice(0, -1),
  head + row + "q",
  head + row.replace("Title", '"Title'),
  head + row.replace("Title", "x".repeat(12000)),
  head + row.replace("a | b", "a||b"),
  head + row.replace("a | b", "a|a"),
  head + row.replace("a | b", Array.from({ length: 101 }, (_, i) => i).join("|")),
]) {
  assert.throws(() => importDaylio(malformed, initial), /Daylio|CSV/);
  assert.deepEqual(initial, snapshot);
}
console.log("Daylio CSV · OK");
