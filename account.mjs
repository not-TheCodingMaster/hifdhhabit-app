// Signing in, and keeping this device and the account in step. No page code in here.
import * as setup from "./setup.mjs";
import { blankLog, restoreLog } from "./progress.mjs";
import { hasPlan, merge, same } from "./merge.mjs";

const URL_ = "https://mpsuvrzcwxykoktcueot.supabase.co";
const API_KEY = "sb_publishable_DBeBblFDx1d1rVrqGR7yjw_HjJujts5"; // public by design: supabase/progress.sql limits what it can do
export const KEYS = { setup: "hifdhhabit.setup", log: "hifdhhabit.log", session: "hifdhhabit.account", synced: "hifdhhabit.synced", asked: "hifdhhabit.asked" };

const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const drop = (...keys) => keys.forEach(key => localStorage.removeItem(key));
const tidy = raw => ({ setup: setup.restore(raw?.setup), log: restoreLog(raw?.log) });
const local = () => tidy({ setup: read(KEYS.setup), log: read(KEYS.log) });
const keep = copy => { write(KEYS.setup, copy.setup); write(KEYS.log, copy.log); };

export const session = () => { const s = read(KEYS.session); return s?.id && s.email ? s : null; };
export const unsaved = () => { const s = session(), done = read(KEYS.synced); return !!s && (done?.id !== s.id || !same(tidy(done), local())); };
// "", "saving", "saved", "offline", "failed", "expired" (sign in again) or "choose" (two different plans)
export let status = "", choices = null, arrival = null;
let changed = () => {};
export const onChange = fn => { changed = fn; };
const say = (value, reload = false) => { status = value; changed(reload); };

class Refused extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }
async function call(path, { method = "GET", body, token, headers } = {}) {
  const res = await fetch(URL_ + path, {
    method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000),
    headers: { apikey: API_KEY, "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }), ...headers },
  });
  const text = await res.text();
  let data = null; try { data = JSON.parse(text); } catch { /* empty reply */ }
  if (!res.ok) throw new Refused(data?.error_code ?? data?.code ?? "", res.status);
  return data;
}
// One at a time, even with several tabs open
const alone = fn => navigator.locks ? navigator.locks.request("hifdhhabit.sync", fn) : fn();

export async function askForLink(email) {
  email = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return "Check the email address and try again.";
  try {
    await call(`/auth/v1/otp?redirect_to=${encodeURIComponent(location.origin + location.pathname)}`, { method: "POST", body: { email, create_user: true } });
    write(KEYS.asked, email);
    return "";
  } catch (e) {
    if (!(e instanceof Refused)) return "We couldn’t connect. Check your internet and try again.";
    if (e.code === "over_email_send_rate_limit" || e.status === 429) return "Too many emails were sent just now. Wait a while, then try again.";
    if (e.code === "email_address_not_authorized") return "Sign-in emails aren’t open to everyone yet. Your progress is still saved on this device.";
    if (e.code === "email_address_invalid" || e.code === "validation_failed") return "Check the email address and try again.";
    return "We couldn’t send the email. Try again in a few minutes.";
  }
}
export const asked = () => read(KEYS.asked);
export const forgetAsked = () => drop(KEYS.asked);

const LATE = "That link has expired or was already used. Ask for a new one.";
// The link in the email comes back here with the sign-in in the address. Returns a message if it didn't work.
export async function arrive(hash) {
  const p = new URLSearchParams(hash);
  if (!p.get("access_token") || !p.get("refresh_token")) return LATE;
  const access = p.get("access_token");
  try {
    const user = await call("/auth/v1/user", { token: access });
    arrival = { id: user.id, email: user.email, access, refresh: p.get("refresh_token"), expires: Date.now() + (Number(p.get("expires_in")) || 3600) * 1000 };
  } catch (e) { return e instanceof Refused ? LATE : "We couldn’t connect. Check your internet and ask for a new link."; }
  // A link this browser didn't ask for could belong to someone else, so check before saving anything to that account
  if (asked() === arrival.email) await accept(); else changed();
  return "";
}
// On phones the email link often opens in the mail app's own browser, away from the plan. Pasting it here signs in here.
export async function pasteLink(text) {
  let link; try { link = new URL(text.trim()); } catch { return "That isn’t the link from the email. Copy the whole link and try again."; }
  if (link.origin !== URL_ || !link.searchParams.get("token")) return "That isn’t the link from the email. Copy the whole link and try again.";
  try {
    const t = await call("/auth/v1/verify", { method: "POST", body: { type: link.searchParams.get("type") || "email", token_hash: link.searchParams.get("token") } });
    arrival = { id: t.user.id, email: t.user.email, access: t.access_token, refresh: t.refresh_token, expires: Date.now() + t.expires_in * 1000 };
  } catch (e) { return e instanceof Refused ? LATE : "We couldn’t connect. Check your internet and try again."; }
  if (asked() === arrival.email) await accept(); else changed();
  return "";
}
export async function accept() {
  write(KEYS.session, arrival); arrival = null; forgetAsked();
  await sync();
}
export const decline = () => { arrival = null; changed(); };

async function freshToken(force) {
  const s = session();
  if (!force && s.expires > Date.now() + 60000) return s.access;
  try {
    const t = await call("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh } });
    write(KEYS.session, { ...s, access: t.access_token, refresh: t.refresh_token, expires: Date.now() + t.expires_in * 1000 });
    return t.access_token;
  } catch (e) { if (e instanceof Refused && e.status >= 400 && e.status < 500 && e.status !== 429) e.expired = true; throw e; }
}
async function signedIn(path, options) {
  try { return await call(path, { ...options, token: await freshToken() }); }
  catch (e) { if (e.expired || e.status !== 401) throw e; return call(path, { ...options, token: await freshToken(true) }); }
}

async function syncNow() {
  const me = session();
  if (!me) return say("");
  if (status !== "saved") say("saving");
  try {
    for (let tries = 0; tries < 5; tries++) {
      const [row] = await signedIn("/rest/v1/progress?select=setup,log,version");
      // Saved by a newer version of the app: leave it alone rather than overwrite it
      if (row && (row.setup?.v !== 1 || row.log?.v !== 1)) throw new Error("newer data");
      const mine = local(), theirs = tidy(row), last = read(KEYS.synced), base = last?.id === me.id ? tidy(last) : null;
      let next;
      if (base && row) next = merge(base, mine, theirs);
      else if (!row || !hasPlan(theirs)) next = mine;
      else if (!hasPlan(mine) || same(mine, theirs)) next = theirs;
      else { choices = { mine, theirs }; return say("choose"); }

      if (!row || !same(next, theirs)) {
        const headers = { Prefer: "return=representation" };
        try {
          const saved = row
            ? await signedIn(`/rest/v1/progress?version=eq.${row.version}&select=version`, { method: "PATCH", headers, body: { ...next, version: row.version + 1, updated_at: new Date().toISOString() } })
            : await signedIn("/rest/v1/progress?select=version", { method: "POST", headers, body: next });
          if (!saved?.length) continue; // another device saved first, so look again
        } catch (e) { if (e.status === 409) continue; throw e; }
      }
      // Keep anything changed here while that was on its way
      const now = local(), result = same(now, mine) ? next : merge(mine, now, next), reload = !same(result, now);
      if (reload) keep(result);
      write(KEYS.synced, { id: me.id, ...next });
      choices = null;
      if (same(result, next)) return say("saved", reload);
      if (reload) changed(true);
    }
    say("failed");
  } catch (e) {
    say(e.expired ? "expired" : e instanceof TypeError || e.name === "TimeoutError" ? "offline" : "failed");
  }
}
export const sync = () => alone(syncNow);

// When the device and the account each have a plan, the person picks one
export async function choose(which) {
  const { theirs } = choices;
  if (which === "account") keep(theirs);
  write(KEYS.synced, { id: session().id, ...theirs });
  choices = null; say("saving", true);
  await sync();
}

// Takes the plan off this device, but only once it's safely in the account. Returns whether it did.
export const signOut = () => alone(async () => {
  await syncNow();
  const safe = status === "saved" && !unsaved();
  if (status !== "expired") signedIn("/auth/v1/logout?scope=local", { method: "POST" }).catch(() => {});
  if (safe) keep({ setup: setup.blank(), log: blankLog() });
  drop(KEYS.session, KEYS.synced); choices = null;
  say("", true);
  return safe;
});
export const deleteAccount = () => alone(async () => {
  try { await signedIn("/rest/v1/rpc/delete_my_account", { method: "POST", body: {} }); } catch { return false; }
  drop(KEYS.session, KEYS.synced); choices = null;
  say("");
  return true;
});
