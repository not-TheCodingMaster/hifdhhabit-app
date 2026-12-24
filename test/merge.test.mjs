import test from "node:test";
import assert from "node:assert/strict";
import * as setup from "../setup.mjs";
import * as sc from "../schedule.mjs";
import * as pr from "../progress.mjs";
import { hasPlan, merge, same } from "../merge.mjs";
const D = "2026-12-24";
const plan = part => ({ ...setup.blank(), juz: [29, 30], strength: "fair", goal: "maintain", done: true, start: D, round: { n: 1, began: D }, ...part });
const copy = (days = {}, part) => ({ setup: plan(part), log: { v: 1, days } });
const day = (...done) => ({ done, due: [1, 2, 3, 4], extra: [] });
const days = x => x.log.days;

test("ticks from two devices on the same day are both kept", () => {
  assert.deepEqual(days(merge(copy(), copy({ [D]: day(1, 2) }), copy({ [D]: day(3) })))[D].done, [1, 2, 3]);
});
test("a tick taken off on one device stays off", () => {
  const base = copy({ [D]: day(1, 2, 3) });
  assert.deepEqual(days(merge(base, copy({ [D]: day(1, 2) }), copy({ [D]: day(1, 2, 3, 4) })))[D].done, [1, 2, 4]);
  assert.deepEqual(days(merge(base, copy(), base)), {});
  assert.deepEqual(days(merge(base, base, copy())), {});
  assert.deepEqual(days(merge(copy({ [D]: day(1) }), copy(), copy({ [D]: day(1) }))), {});
});
test("a setup change is kept, whichever device made it", () => {
  const base = copy(), changed = copy({}, { minutes: 60 });
  assert.equal(merge(base, changed, base).setup.minutes, 60);
  assert.equal(merge(base, base, changed).setup.minutes, 60);
});
test("a round finished on one device isn't undone by the other", () => {
  const next = { round: { n: 2, began: "2026-12-30" } };
  assert.deepEqual(merge(copy(), copy({}, { minutes: 60 }), copy({}, next)).setup.round, next.round);
  assert.deepEqual(merge(copy(), copy({}, next), copy({}, { minutes: 60 })).setup.round, next.round);
  assert.equal(merge(copy({}, next), { setup: setup.blank(), log: pr.blankLog() }, copy({}, next)).setup.round, null);
});
test("starting over on one device clears the other", () => {
  const base = copy({ [D]: day(1) }), blank = { setup: setup.blank(), log: pr.blankLog() };
  assert.ok(!hasPlan(merge(base, blank, base))); assert.ok(!hasPlan(merge(base, base, blank)));
});
test("the database changing the order of keys doesn't count as a change", () => {
  assert.ok(same({ a: 1, b: { c: [1, 2], d: null } }, { b: { d: null, c: [1, 2] }, a: 1 })); assert.ok(!same([1, 2], [2, 1]));
});
test("two devices used at random for 60 days end up the same, with every tick kept", () => {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  let server = copy(); const dev = [0, 1].map(() => ({ base: server, now: server })), ticked = new Map();
  const sync = d => { const next = merge(d.base, d.now, server); server = d.base = d.now = JSON.parse(JSON.stringify(next)); };
  for (let i = 0, today = D; i < 60; i++, today = sc.addDays(today, 1)) for (let turn = 0; turn < 4; turn++) {
    const d = dev[rnd() > .5 ? 1 : 0];
    d.now = { ...d.now, setup: { ...d.now.setup, round: sc.currentRound(d.now.setup, d.now.log, today) } };
    const [x] = sc.upcoming(d.now.setup, d.now.log, today, 1), pages = [...x.main, ...x.weak].filter(() => rnd() > .4);
    if (pages.length) { d.now = { ...d.now, log: pr.mark(d.now.log, today, pages, true, x) }; pages.forEach(p => ticked.set(`${today} ${p}`, true)); }
    if (rnd() > .5) sync(d);
  }
  sync(dev[0]); sync(dev[1]); sync(dev[0]);
  assert.ok(same(dev[0].now, dev[1].now));
  for (const key of ticked.keys()) { const [d, p] = key.split(" "); assert.ok(server.log.days[d].done.includes(+p), key); }
  assert.ok(server.setup.round.n > 2);
});
