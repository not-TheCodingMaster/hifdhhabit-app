import test from "node:test";
import assert from "node:assert/strict";
import * as setup from "../setup.mjs";
import * as sc from "../schedule.mjs";
import * as pr from "../progress.mjs";
const make = part => ({ ...setup.blank(), strength: "fair", goal: "maintain", ...part });
const D = "2026-12-24";

test("portions to tick cover the session exactly, a few pages at a time", () => {
  for (const pagesPerDay of [1, 4, 5, 6, 11, 20, 47, 300]) {
    const s = make({ juz: Array.from({ length: 30 }, (_, i) => i + 1), weak: ["j7"], pagesPerDay });
    for (const x of sc.upcoming(s, pr.blankLog(), D, 8)) for (const pages of [x.main, x.weak]) {
      const c = pr.chunks(s, pages);
      assert.deepEqual(c.flatMap(q => q.list), pages);
      assert.ok(c.every(q => q.name && q.list.length <= Math.max(5, Math.ceil(pages.length / 6))));
    }
  }
});
test("ticking and unticking move a day between none, some and all", () => {
  const due = { main: [1, 2, 3], weak: [293] }; let log = pr.blankLog();
  assert.equal(pr.dayStatus(log, D), "none");
  log = pr.mark(log, D, [1, 2, 3], true, due); assert.equal(pr.dayStatus(log, D), "some"); assert.equal(pr.finishedSessions(log), 0);
  log = pr.mark(log, D, [293], true, due); assert.equal(pr.dayStatus(log, D), "all"); assert.equal(pr.finishedSessions(log), 1);
  log = pr.mark(log, D, [293], false, due); assert.equal(pr.dayStatus(log, D), "some");
  log = pr.mark(log, D, [1, 2, 3], false, due); assert.deepEqual(log, pr.blankLog());
});
test("extra practice doesn't count towards the round", () => {
  const log = pr.mark(pr.blankLog(), D, [1, 293], true, { main: [1, 2], weak: [293] });
  assert.deepEqual([...sc.revisedInOrder(log, D, "2027-01-01")], [1]);
});
test("damaged logs are repaired, and logs from before extra practice was recorded still load", () => {
  const log = pr.mark(pr.blankLog(), D, [1, 2, 582], true, { main: [1, 2, 582], weak: [] });
  assert.deepEqual(pr.restoreLog(JSON.parse(JSON.stringify(log))), log);
  assert.deepEqual(pr.restoreLog({ v: 1, days: { [D]: { done: [1], due: [1, 2] } } }).days[D], { done: [1], due: [1, 2], extra: [] });
  for (const bad of [null, 3, {}, { v: 1, days: { x: { done: [1] }, [D]: { done: ["1", 700] }, "2026-12-25": null } }]) assert.deepEqual(pr.restoreLog(bad), pr.blankLog());
});
