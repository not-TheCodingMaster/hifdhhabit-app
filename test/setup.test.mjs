import test from "node:test";
import assert from "node:assert/strict";
import { JUZ, SURAHS, PAGES } from "../quran.mjs";
import * as s from "../setup.mjs";
const make = part => ({ ...s.blank(), ...part });
const all = JUZ.map((_, i) => i + 1);

test("juz and surahs each cover every page with no gaps", () => {
  for (const list of [JUZ, SURAHS.map(x => x.slice(1))]) {
    assert.equal(list[0][0], 1); assert.equal(list.at(-1)[1], PAGES);
    for (let i = 1; i < list.length; i++) assert.ok(list[i][0] - list[i - 1][1] <= 1 && list[i][0] >= list[i - 1][0]);
  }
  assert.equal(JUZ.length, 30); assert.equal(SURAHS.length, 114);
});
test("the whole Quran is 604 pages, with shared pages counted once", () => {
  assert.equal(s.memorizedPages(make({ juz: all })).length, 604);
  assert.equal(s.memorizedPages(make({ juz: [6, 7] })).length, 40);
  assert.equal(s.memorizedPages(make({ surahs: [112, 113, 114] })).length, 1);
});
test("a surah inside a chosen juz isn't listed twice", () => {
  assert.deepEqual(s.portions(make({ juz: [30], surahs: [18, 112] })), ["j30", "s18"]);
});
test("suggested pages fit the time and never exceed what's memorized", () => {
  assert.equal(s.suggestedPages(make({ juz: all, strength: "strong", minutes: 30 })), 20);
  assert.equal(s.suggestedPages(make({ juz: all, strength: "weak", minutes: 30 })), 10);
  assert.equal(s.suggestedPages(make({ surahs: [67], strength: "strong", minutes: 240 })), 3);
  assert.equal(s.suggestedPages(make({ juz: [1], strength: "weak", minutes: 5 })), 1);
  for (const strength of ["strong", "fair", "weak"]) for (let minutes = 5; minutes <= 240; minutes += 5)
    assert.ok(s.minutesNeeded(make({ juz: all, strength, minutes })) <= minutes);
});
test("weak portions that are no longer chosen don't count", () => {
  assert.equal(s.weakPages(make({ juz: [1], weak: ["j1", "j2"] })).length, 21);
});
test("damaged saves are repaired, and good ones survive", () => {
  for (const bad of [null, 5, "x", [], { v: 9 }]) assert.deepEqual(s.restore(bad), s.blank());
  const r = s.restore({ v: 1, juz: [31, 2, 2, "3", 1], surahs: {}, strength: "toString", weak: ["j1", "<b>"], asked: 2, minutes: -4, days: [9, 1], goal: 1, done: true });
  assert.deepEqual([r.juz, r.surahs, r.strength, r.weak, r.minutes, r.days, r.done], [[1, 2], [], null, ["j1"], 30, [1], false]);
  const good = make({ juz: [30], strength: "fair", weak: ["j30"], goal: "maintain", pagesPerDay: 4, done: true });
  assert.deepEqual(s.restore(JSON.parse(JSON.stringify(good))), good);
});
test("weak marks from the first, unclear question are dropped, and nothing else is", () => {
  const old = make({ juz: [2, 3], strength: "fair", weak: ["j2"], goal: "maintain", done: true, start: "2026-12-23" }); delete old.asked;
  assert.deepEqual(s.restore(old), { ...old, asked: 2, weak: [] });
});
