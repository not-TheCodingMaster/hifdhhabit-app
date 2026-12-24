// The user's setup and the sums based on it. No page code in here, so it can be tested on its own.
import { JUZ, SURAHS } from "./quran.mjs";

export const STEPS = ["memorized", "strength", "time", "goals"];
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]; // 0 is Sunday, as in Date.getDay()

// Minutes to revise one page from memory. These are starting estimates.
export const MINUTES_PER_PAGE = { strong: 1.5, fair: 2, weak: 3 };
export const GOALS = ["maintain", "strengthen", "rebuild"];

export const blank = () => ({
  v: 1, juz: [], surahs: [], strength: null, weak: [],
  asked: 2, // version of the "especially weak" question that `weak` answers
  minutes: 30, days: [...EVERY_DAY], pagesPerDay: null, goal: null, done: false,
  // Days are written YYYY-MM-DD
  start: null, // when the first plan was made
  round: null, // the round in progress: { n, began }
  gentle: null, // when "Come back after a break" was chosen
});

const range = ([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const ordered = set => [...set].sort((a, b) => a - b);
export const juzPages = juz => new Set(juz.flatMap(j => range(JUZ[j - 1])));

// A surah is covered when every page of it is already in the chosen juz
export const isCovered = (surah, pages) => range(SURAHS[surah - 1].slice(1)).every(p => pages.has(p));

// The chosen portions as ids: "j30" for a juz, "s18" for a surah
export function portions(s) {
  const pages = juzPages(s.juz);
  return [...s.juz.map(j => `j${j}`), ...s.surahs.filter(n => !isCovered(n, pages)).map(n => `s${n}`)];
}
export const portionPages = id => range(id[0] === "j" ? JUZ[id.slice(1) - 1] : SURAHS[id.slice(1) - 1].slice(1));
export const portionName = id => id[0] === "j" ? `Juz ${id.slice(1)}` : SURAHS[id.slice(1) - 1][0];

export const memorizedPages = s => ordered(new Set(portions(s).flatMap(portionPages)));
export const weakPages = s => {
  const chosen = new Set(portions(s));
  return ordered(new Set(s.weak.filter(id => chosen.has(id)).flatMap(portionPages)));
};

export const suggestedPages = s =>
  Math.max(1, Math.min(memorizedPages(s).length, Math.floor(s.minutes / MINUTES_PER_PAGE[s.strength || "fair"])));
export const dailyPages = s => Math.max(1, Math.min(s.pagesPerDay ?? suggestedPages(s), memorizedPages(s).length));
export const minutesNeeded = s => Math.round(dailyPages(s) * MINUTES_PER_PAGE[s.strength || "fair"]);

export const problem = (s, step) => ({
  memorized: portions(s).length ? "" : "Choose at least one juz or surah to continue.",
  strength: s.strength ? "" : "Choose how strong your memorization feels to continue.",
  time: s.days.length ? "" : "Choose at least one day to continue.",
  goals: s.goal ? "" : "Choose your main goal to continue.",
})[step];
export const firstUnfinished = s => STEPS.find(step => problem(s, step)) || null;

export const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

// Turn whatever was saved back into a valid setup, dropping anything unusable
export function restore(raw) {
  const s = blank();
  if (!raw || typeof raw !== "object" || raw.v !== 1) return s;
  const ints = (list, min, max) => Array.isArray(list)
    ? ordered(new Set(list.filter(n => Number.isInteger(n) && n >= min && n <= max))) : [];
  s.juz = ints(raw.juz, 1, 30);
  s.surahs = ints(raw.surahs, 1, 114);
  s.days = Array.isArray(raw.days) ? ints(raw.days, 0, 6) : s.days;
  if (Object.hasOwn(MINUTES_PER_PAGE, raw.strength)) s.strength = raw.strength;
  if (GOALS.includes(raw.goal)) s.goal = raw.goal;
  if (Number.isInteger(raw.minutes) && raw.minutes >= 5 && raw.minutes <= 240) s.minutes = raw.minutes;
  if (Number.isInteger(raw.pagesPerDay) && raw.pagesPerDay >= 1 && raw.pagesPerDay <= 604) s.pagesPerDay = raw.pagesPerDay;
  const chosen = new Set(portions(s));
  // The first wording was easy to mistake for a list to confirm, so those answers are dropped
  s.weak = raw.asked === 2 && Array.isArray(raw.weak) ? [...new Set(raw.weak.filter(id => chosen.has(id)))] : [];
  if (DAY.test(raw.start)) s.start = raw.start;
  if (DAY.test(raw.gentle)) s.gentle = raw.gentle;
  if (Number.isInteger(raw.round?.n) && raw.round.n >= 1 && DAY.test(raw.round.began)) s.round = { n: raw.round.n, began: raw.round.began };
  s.done = raw.done === true && !firstUnfinished(s);
  return s;
}
