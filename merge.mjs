// Combines the copy on this device with the copy in the account. `base` is the last copy both agreed on, so
// whatever differs from it is a change someone made, and changes from two devices can be kept together.
const canon = v => Array.isArray(v) ? v.map(canon)
  : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v ?? null;
export const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

export const hasPlan = ({ setup, log }) => setup.done || Object.keys(log.days).length > 0;

function mergeDay(base, mine, theirs) {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  const [b, m, t] = [base, mine, theirs].map(e => new Set(e?.done));
  // Where the two differ on a page, one of them changed it since `base`. Keep that change.
  const done = [...new Set([...m, ...t])].filter(p => m.has(p) === t.has(p) || !b.has(p)).sort((x, y) => x - y);
  if (!done.length) return;
  const { due, extra } = mine ?? theirs, own = new Set(extra), main = new Set(due.filter(p => !own.has(p)));
  const all = [...new Set([...extra, ...(theirs?.extra ?? [])])].filter(p => !main.has(p));
  return { done, due, extra: all.sort((x, y) => x - y) };
}

export function merge(base, mine, theirs) {
  const days = {};
  for (const day of new Set([...Object.keys(mine.log.days), ...Object.keys(theirs.log.days)])) {
    const entry = mergeDay(base.log.days[day], mine.log.days[day], theirs.log.days[day]);
    if (entry) days[day] = entry;
  }
  // The round moves on by itself, so it doesn't count as a change to the setup
  const chosen = ({ round, ...rest }) => rest;
  const [setup, other] = same(chosen(mine.setup), chosen(base.setup)) ? [theirs.setup, mine.setup] : [mine.setup, theirs.setup];
  const ahead = other.start === setup.start && (other.round?.n ?? 0) > (setup.round?.n ?? 0);
  return { setup: ahead ? { ...setup, round: other.round } : setup, log: { ...mine.log, days } };
}
