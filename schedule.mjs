// Turns a setup, and what has been revised so far, into revision sessions.
//
// Each session has two parts:
//   main: the next pages in mushaf order, until everything has been revised once (a round)
//   weak: a few extra pages from the weak portions, taken in turn, leaving out any that the
//         main part reaches in the next few sessions anyway
import { JUZ, SURAHS } from "./quran.mjs";
import { memorizedPages, weakPages, dailyPages, juzPages, MINUTES_PER_PAGE } from "./setup.mjs";

// How much of a session goes to weak portions
export const WEAK_SHARE = { maintain: 1 / 5, strengthen: 1 / 3, rebuild: 1 / 5 };
export const SOON = 3; // sessions ahead that count as "due soon"
// "Come back after a break" starts at half size, then three quarters, a week at a time
export const RAMP = [.5, .75];

// Dates are local calendar days written as YYYY-MM-DD
export const dayOf = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, "0")).join("-");
export const toDate = day => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (day, n) => { const d = toDate(day); d.setDate(d.getDate() + n); return dayOf(d); };

// Pages revised in order between two days, up to but not including `before`. Extra practice doesn't count.
export function revisedInOrder(log, from, before) {
  const pages = new Set();
  for (const [day, entry] of Object.entries(log.days)) if (day >= from && day < before) {
    const extra = new Set(entry.extra);
    for (const p of entry.done) if (!extra.has(p)) pages.add(p);
  }
  return pages;
}

// Which round it is today, and the day it began. A round is over once every page has been revised in order,
// however long that took, and the next one begins the day after.
export function currentRound(s, log, today) {
  let { n, began } = s.round ?? { n: 1, began: s.start ?? today };
  const all = memorizedPages(s);
  if (!all.length) return { n, began };
  for (const day of Object.keys(log.days).sort()) if (day >= began && day < today) {
    const done = revisedInOrder(log, began, addDays(day, 1));
    if (all.every(p => done.has(p))) { n++; began = addDays(day, 1); }
  }
  return { n, began };
}

// Sessions from `today` on, worked out from what has really been revised before today. Anything missed is still
// waiting, so it comes first, at the usual daily amount. Later sessions assume the earlier ones get done.
export function* plan(s, log, today) {
  const all = memorizedPages(s), weak = weakPages(s), size = dailyPages(s);
  if (!all.length || !s.days.length) return;
  const mixed = weak.length > 0 && weak.length < all.length;
  const past = Object.keys(log.days).filter(day => day < today).sort();
  let { n: round, began } = currentRound(s, log, today);
  const done = revisedInOrder(log, began, today);
  let left = all.filter(p => !done.has(p));
  let number = past.filter(day => day >= began).length + 1;
  let practised = past.filter(day => day >= (s.gentle ?? s.start ?? "")).length;
  const last = new Map(); // the day each page was last revised, for choosing weak pages
  for (const day of past) for (const p of log.days[day].done) last.set(p, day);

  for (let day = today; ; day = addDays(day, 1)) {
    if (!s.days.includes(toDate(day).getDay())) continue;
    const week = Math.floor(practised / s.days.length);
    const total = Math.ceil(size * (s.goal === "rebuild" ? RAMP[week] ?? 1 : 1));
    // A one-page session can't be split, so every third one goes to a weak page
    let extra = !mixed ? 0 : total === 1 ? Number(number % 3 === 0)
      : Math.min(weak.length, total - 1, Math.max(1, Math.round(total * WEAK_SHARE[s.goal || "maintain"])));
    const ahead = Math.min(SOON * total, Math.ceil(all.length / 4));
    let main, picks;
    for (; ; extra--) {
      main = left.slice(0, total - extra);
      if (!extra) { picks = []; break; }
      // Pages that are due soon aren't extra practice. Of the rest, take those left longest.
      const soon = new Set(left.slice(0, main.length + ahead));
      picks = weak.filter(p => !soon.has(p))
        .sort((a, b) => (last.get(a) ?? "").localeCompare(last.get(b) ?? "") || a - b).slice(0, extra).sort((a, b) => a - b);
      if (picks.length === extra) break;
    }
    left = left.slice(main.length);
    yield { round, number, last: !left.length, main, weak: picks, day };
    for (const p of [...main, ...picks]) last.set(p, day);
    practised++; number++;
    if (!left.length) { left = all; round++; number = 1; }
  }
}

const EMPTY = { days: {} };
export function upcoming(s, log, today, count) {
  const list = [];
  for (const session of plan(s, log, today)) { list.push(session); if (list.length >= count) break; }
  return list;
}
// How long everything takes from a fresh start
export function fullRound(s) {
  let count = 0;
  for (const session of plan({ ...s, days: s.days.length ? s.days : [0], round: null, start: null, gentle: null }, EMPTY, "2026-01-01")) { count++; if (session.last) break; }
  return { sessions: count, weeks: Math.ceil(count / Math.max(1, s.days.length)) };
}
export function roundEnds(s, log, today) {
  for (const session of plan(s, log, today)) if (session.last) return session.day;
}

// Planned days missed in a row just before today, looking back no further than the start
export function missedBefore(s, log, today) {
  let missed = 0;
  for (let day = addDays(today, -1); s.start && day >= s.start && !log.days[day]; day = addDays(day, -1))
    if (s.days.includes(toDate(day).getDay())) missed++;
  return missed;
}

export const pageCount = session => session.main.length + session.weak.length;
export const minutesFor = (s, session) => Math.max(1, Math.round(pageCount(session) * MINUTES_PER_PAGE[s.strength || "fair"]));

// Group pages into unbroken runs and describe each one
export function describe(s, pages) {
  const runs = [];
  for (const p of pages) { const r = runs.at(-1); if (r && r.to === p - 1) r.to = p; else runs.push({ from: p, to: p }); }
  const inJuz = juzPages(s.juz);
  return runs.map(({ from, to }) => {
    const names = [], juz = new Set();
    SURAHS.forEach(([name, first, last], i) => {
      for (let p = Math.max(from, first); p <= Math.min(to, last); p++)
        if (inJuz.has(p) || s.surahs.includes(i + 1)) { names.push(name); break; }
    });
    for (let p = from; p <= to; p++) {
      const holding = JUZ.map((_, i) => i + 1).filter(j => JUZ[j - 1][0] <= p && p <= JUZ[j - 1][1]);
      juz.add(holding.find(j => s.juz.includes(j)) ?? holding.at(-1));
    }
    const j = [...juz];
    return {
      from, to,
      name: names.length < 3 ? names.join(" and ") : `${names[0]} to ${names.at(-1)}`,
      pages: from === to ? `Page ${from}` : `Pages ${from}–${to}`,
      juz: j.length === 1 ? `Juz ${j[0]}` : `Juz ${j[0]}–${j.at(-1)}`,
    };
  });
}
