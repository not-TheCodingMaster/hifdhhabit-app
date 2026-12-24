import test from "node:test";
import assert from "node:assert/strict";
import { JUZ } from "../quran.mjs";
import * as setup from "../setup.mjs";
import * as sc from "../schedule.mjs";
import { blankLog, mark } from "../progress.mjs";
const all = JUZ.map((_, i) => i + 1), D = "2026-12-24";
const make = part => ({ ...setup.blank(), strength: "fair", goal: "maintain", start: D, round: { n: 1, began: D }, ...part });
const take = (s, n, day = D, log = blankLog()) => sc.upcoming(s, log, day, n);
const finish = (log, x) => mark(log, x.day, [...x.main, ...x.weak], true, x);

test("every setup revises each page exactly once a round, in order, within the session size", () => {
  const picks = [{ juz: all }, { juz: [30] }, { juz: [6, 7, 30] }, { surahs: [18, 36, 67] }, { surahs: [112] }, { juz: [1], surahs: [18, 114] }];
  let checked = 0;
  for (const p of picks) for (const goal of setup.GOALS) for (const minutes of [5, 20, 60, 240]) for (const strength of ["strong", "weak"]) {
    const base = make({ ...p, goal, minutes, strength }), ids = setup.portions(base);
    for (const weak of [[], ids.slice(0, 1), ids.slice(-1), ids]) for (const days of [[1], setup.EVERY_DAY]) {
      const s = { ...base, weak, days }, size = setup.dailyPages(s), pages = setup.memorizedPages(s), weakSet = new Set(setup.weakPages(s));
      const n = sc.fullRound(s).sessions, list = take(s, n * 2);
      const round = list.slice(0, n);
      assert.deepEqual(round.flatMap(x => x.main), pages);
      assert.ok(round.at(-1).last); assert.equal(list[n].round, 2); assert.equal(list[n].number, 1);
      for (const x of list) {
        const day = [...x.main, ...x.weak];
        assert.ok(day.length >= 1 && day.length <= size);
        assert.equal(new Set(day).size, day.length);
        assert.ok(x.weak.every(q => weakSet.has(q)));
        assert.ok(days.includes(sc.toDate(x.day).getDay()));
      }
      checked++;
    }
  }
  assert.equal(checked, 1152);
});
test("weak portions come up more often than the rest", () => {
  const s = make({ juz: [1, 2, 3, 4, 5], weak: ["j2"], goal: "strengthen", pagesPerDay: 9 }), seen = {};
  for (const x of take(s, sc.fullRound(s).sessions)) for (const p of [...x.main, ...x.weak]) seen[p] = (seen[p] || 0) + 1;
  const weak = setup.weakPages(s).map(p => seen[p]);
  assert.ok(Math.min(...weak) >= 2); assert.equal(seen[1], 1);
});
test("extra practice is never just the next few pages in order", () => {
  // Reported by a tester: Juz 2 marked as weak gave pages 22-30 with 31-32 as "extra"
  const s = make({ juz: all.slice(1), weak: ["j2"], pagesPerDay: 11 });
  assert.deepEqual(take(s, 1).map(x => [x.main[0], x.main.at(-1), x.weak.length]), [[22, 32, 0]]);
  const list = take(s, 60);
  assert.ok(list.some(x => x.weak.length));
  list.forEach((x, i) => {
    const soon = new Set(list.slice(i, i + 3).filter(y => y.round === x.round).flatMap(y => y.main));
    assert.ok(x.weak.every(p => !soon.has(p)));
  });
});
test("coming back after a break starts gently, and missed days don't use up the gentle weeks", () => {
  const s = make({ juz: all, goal: "rebuild", pagesPerDay: 20, days: [1, 3, 5], gentle: D });
  assert.deepEqual(take(s, 8).map(sc.pageCount), [10, 10, 10, 15, 15, 15, 20, 20]);
  const log = finish(blankLog(), take(s, 1)[0]);
  assert.deepEqual(take(s, 3, "2027-01-20", log).map(sc.pageCount), [10, 10, 15]);
});
test("the plan skips rest days and survives month, year and clock changes", () => {
  const s = make({ juz: [30], days: [5, 0] });
  assert.deepEqual(take(s, 4, "2026-12-30").map(x => x.day), ["2027-01-01", "2027-01-03", "2027-01-08", "2027-01-10"]);
  for (const day of ["2026-03-08", "2026-03-29", "2026-10-25", "2026-11-01", "2028-02-28"]) {
    const next = sc.addDays(day, 1); assert.ok(next > day); assert.equal(sc.addDays(next, -1), day);
  }
});
test("doing every session follows the plan that was shown", () => {
  for (const weak of [[], ["j29"]]) {
    const s = make({ juz: [27, 28, 29, 30], weak }), shown = take(s, 12); let log = blankLog();
    for (const x of shown) { assert.deepEqual(take(s, 1, x.day, log)[0], x); log = finish(log, x); }
  }
});
test("missing days pushes the plan back without losing pages or adding to a day", () => {
  const s = make({ juz: [28, 29, 30] }), before = take(s, 6); let log = finish(blankLog(), before[0]);
  const back = take(s, 5, sc.addDays(D, 4), log);
  assert.deepEqual(back.map(x => x.main), before.slice(1).map(x => x.main));
  assert.equal(sc.missedBefore(s, log, sc.addDays(D, 4)), 3);
  assert.equal(sc.missedBefore({ ...s, days: [4, 1] }, log, sc.addDays(D, 4)), 0);
});
test("what's left of a half-finished day comes first next time", () => {
  const s = make({ juz: [30], pagesPerDay: 6 }), [x] = take(s, 1);
  const log = mark(blankLog(), D, x.main.slice(3), true, x);
  assert.deepEqual(take(s, 1, sc.addDays(D, 1), log)[0].main, [582, 583, 584, 588, 589, 590]);
});
test("a month of random missed and half days still covers every page and never overloads a day", () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const weak of [[], ["j2"]]) for (const goal of setup.GOALS) {
    let s = make({ juz: [1, 2, 3, 30], weak, goal, days: [0, 1, 2, 4, 5], gentle: D }), log = blankLog(), day = D, rounds = 1;
    const size = setup.dailyPages(s);
    for (let i = 0; i < 90; i++, day = sc.addDays(day, 1)) {
      const now = sc.currentRound(s, log, day);
      if (now.n > rounds) {
        assert.ok(setup.memorizedPages(s).every(p => sc.revisedInOrder(log, s.round.began, now.began).has(p)));
        rounds = now.n;
      }
      s = { ...s, round: now };
      const x = take(s, 1, day, log)[0], pages = [...x.main, ...x.weak];
      assert.ok(pages.length <= size && x.main.length);
      if (x.day === day && rnd() > .35) log = mark(log, day, rnd() > .3 ? pages : pages.filter(() => rnd() > .5), true, x);
    }
    assert.ok(rounds >= 2, `${goal} finished ${rounds - 1} rounds`);
  }
});
test("changing the setup keeps your place", () => {
  let s = make({ juz: [29, 30] }), log = blankLog();
  for (const x of take(s, 2)) log = finish(log, x);
  const done = sc.revisedInOrder(log, D, "2027-01-01"), day = sc.addDays(D, 2);
  s = { ...s, juz: [1, 29, 30], pagesPerDay: 10 };
  const list = take(s, sc.fullRound(s).sessions, day, log), rest = list.slice(0, list.findIndex(x => x.last) + 1).flatMap(x => x.main);
  assert.ok(rest.every(p => !done.has(p))); assert.equal(rest.length + done.size, setup.memorizedPages(s).length);
});
test("portions are named by the surahs that were chosen", () => {
  assert.deepEqual(sc.describe(make({ juz: [30] }), [582, 583, 584, 585]).map(r => [r.name, r.pages, r.juz]), [["An-Naba to ’Abasa", "Pages 582–585", "Juz 30"]]);
  assert.equal(sc.describe(make({ surahs: [112] }), [604])[0].name, "Al-Ikhlas");
  assert.equal(sc.describe(make({ juz: [6] }), [121])[0].juz, "Juz 6");
  assert.equal(sc.describe(make({ juz: [1, 30] }), [21, 582]).length, 2);
});
