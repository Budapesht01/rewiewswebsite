import test from "node:test";
import assert from "node:assert/strict";
import { dayIndex, compareDays, progress } from "../memoria/insights.js";

const entry = (date, mood = 3, activities = ["a"], important = false) => ({
  date,
  mood,
  activities,
  important,
});
const goal = { period: "day", target: 1, activity: "a", start: "2024-01-01" };

test("Multiple entries share a calendar day. Activity and star are unions.", () => {
  const days = dayIndex([entry("2024-02-29", 5, ["a"], true), entry("2024-02-29", 1, ["b", "a"])]);
  const d = days.get("2024-02-29");
  assert.equal(days.size, 1);
  assert.deepEqual([d.count, d.mood, d.important, ...d.activities], [2, 3, true, "a", "b"]);
  assert.equal(progress(days, goal, "2024-02-29").done, 1);
});
test("Only compare cohorts with at least three observed days each", () => {
  const days = [
    ...dayIndex(
      [1, 2, 3, 4, 5, 6].map((i) => entry("2025-01-0" + i, i > 3 ? 1 : 4, i > 3 ? [] : ["a", "b"]))
    ).values(),
  ];
  assert.equal(compareDays(days.slice(0, 5), ["a"]).delta, null);
  assert.deepEqual(compareDays(days, ["a", "b"]), { mean: 4, delta: 3, count: 3, other: 3 });
});
test("Streaks cross leap days, skip future entries and keep a pending day open", () => {
  const days = dayIndex(["2024-02-28", "2024-02-29", "2024-03-01", "2024-03-04"].map((d) => entry(d)));
  assert.deepEqual(progress(days, goal, "2024-03-02"), {
    done: 0,
    streak: 3,
    record: 3,
    first: "2024-03-02",
  });
  assert.equal(progress(days, goal, "2024-03-03").streak, 0);
  assert.equal(progress(days, goal, "2024-03-04").streak, 1);
  assert.equal(progress(days, { ...goal, start: "2024-02-29" }, "2024-03-02").record, 2);
});
test("Monday boundaries, month and year changes, excluded activities", () => {
  const days = dayIndex(
    ["2024-12-28", "2024-12-29", "2024-12-30", "2025-01-01"]
      .map((d) => entry(d))
      .concat(entry("2025-01-02", 4, ["b"]))
  );
  assert.deepEqual(progress(days, { ...goal, period: "week", target: 2 }, "2025-01-02"), {
    done: 2,
    streak: 2,
    record: 2,
    first: "2024-12-30",
  });
  assert.deepEqual(progress(days, { ...goal, period: "month" }, "2025-01-02"), {
    done: 1,
    streak: 2,
    record: 2,
    first: "2025-01-01",
  });
});
