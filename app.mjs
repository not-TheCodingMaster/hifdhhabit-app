import { JUZ, SURAHS } from "./quran.mjs";
import * as setup from "./setup.mjs";
import * as schedule from "./schedule.mjs";
import * as progress from "./progress.mjs";
import * as account from "./account.mjs";
import { hasPlan } from "./merge.mjs";

const { setup: KEY, log: LOG } = account.KEYS;
const $ = id => document.getElementById(id);
const count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const DAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]];
const VIEWS = [...setup.STEPS, "plan", "setup", "account"];
const GOAL = { maintain: "Keep it all strong", strengthen: "Fix my weak parts", rebuild: "Come back after a break" };
const STRENGTH = { strong: "Strong", fair: "Fair", weak: "Weak" };

let state = setup.blank(), log = progress.blankLog(), view = "memorized", shown = 7;
// For testing: ?ahead=3 shows the app as it would be in 3 days, and saves nothing
const AHEAD = Math.min(365, Math.max(0, parseInt(new URLSearchParams(location.search).get("ahead"), 10) || 0));
const today = () => schedule.addDays(schedule.dayOf(new Date()), AHEAD);
let drawnOn = today(); // the day on screen, which may be yesterday just after midnight
const load = (key, restore) => { try { return restore(JSON.parse(localStorage.getItem(key))); } catch { return restore(null); } };
const loadAll = () => { state = load(KEY, setup.restore); log = load(LOG, progress.restoreLog); };
loadAll();
const save = () => {
  if (AHEAD) return;
  try { localStorage.setItem(KEY, JSON.stringify(state)); localStorage.setItem(LOG, JSON.stringify(log)); $("notice").hidden = true; }
  catch { $("notice").hidden = false; }
  syncSoon();
};
// Send changes to the account shortly after they're made
let waiting = 0;
const syncSoon = () => { clearTimeout(waiting); if (!AHEAD && account.unsaved()) waiting = setTimeout(account.sync, 1200); };
// Bring the saved round up to date. Setups saved before there was a plan have no start day yet.
const settle = () => {
  if (!state.done) return;
  state.start ??= today();
  state.round = schedule.currentRound(state, log, drawnOn);
  save();
};
if (AHEAD) {
  $("notice").hidden = false;
  $("notice").textContent = `Preview: this is your plan ${count(AHEAD, "day")} from now if you revise nothing until then. Nothing you do here is saved.`;
}
settle();
const weakNames = ids => (ids ?? state.weak).map(setup.portionName).join(", ");
const toggle = (list, value) => list.includes(value) ? list.filter(v => v !== value) : [...list, value];
const sorted = list => list.sort((a, b) => a - b);

// Build the lists once. draw() only updates them, so focus and scroll stay put.
$("juz").innerHTML = JUZ.map((_, i) => `<button type="button" id="juz-${i + 1}" aria-label="Juz ${i + 1}">${i + 1}</button>`).join("");
$("surahs").innerHTML = SURAHS.map(([name], i) =>
  `<label id="row-${i + 1}"><input type="checkbox" id="surah-${i + 1}"><span>${i + 1}. ${name}</span><small></small></label>`).join("");
$("days").innerHTML = DAYS.map(([d, name]) => `<button type="button" id="day-${d}">${name}</button>`).join("");

const LEAF = "M0-108C17-140 25-172 21-204C17-228 6-240 0-252C-6-240-17-228-21-204C-25-172-17-140 0-108Z";
const turn = i => `rotate(${i * 12})`;
$("flower").innerHTML = JUZ.map((_, i) => `<path class="bed" transform="${turn(i)}" d="${LEAF}"/>`).join("")
  + JUZ.map((_, i) => {
    const a = i * Math.PI / 15;
    return `<g transform="${turn(i)}"><path id="leaf-${i + 1}" d="${LEAF}" style="transform-origin:0 -108px"/></g><text x="${Math.sin(a) * 276}" y="${-Math.cos(a) * 276}">${i + 1}</text>`;
  }).join("") + `<circle r="98" fill="#fdf3dc"/><text id="n" y="-10"></text><text id="u" y="36"></text>`;

function drawFlower(pages) {
  const have = new Set(pages), weak = new Set(setup.weakPages(state));
  const session = view === "plan" ? schedule.upcoming(state, log, drawnOn, 1)[0] : null;
  const due = new Set(session?.day === drawnOn ? [...session.main, ...session.weak].filter(p => !progress.isDone(log, drawnOn, [p])) : []);
  const revised = session ? revisedThisRound() : null;
  JUZ.forEach(([from, to], i) => {
    // Count the pages that belong to this juz alone, so a shared page doesn't light up its neighbour
    const last = i < 29 ? Math.min(to, JUZ[i + 1][0] - 1) : to;
    let known = 0, soft = 0, now = 0, fresh = 0;
    for (let p = from; p <= last; p++) { known += have.has(p); soft += weak.has(p); now += due.has(p); fresh += !!revised?.has(p); }
    const leaf = $(`leaf-${i + 1}`);
    leaf.style.transform = `scale(${known ? Math.max(.25, known / (last - from + 1)) : 0})`;
    leaf.style.opacity = !revised || now || !known ? 1 : .3 + .7 * fresh / known;
    leaf.style.fill = now ? "#e3b04f" : soft && !revised ? "#e2703a" : "#fdf3dc";
  });
  const n = session ? due.size || revised.size : pages.length;
  $("n").textContent = n;
  $("u").textContent = `${n === 1 ? "page" : "pages"}${due.size ? " to go" : session ? " revised" : ""}`;
  $("key").textContent = !pages.length ? "Your memorization will fill in here, one petal for each juz."
    : session ? `Petals brighten as you revise each juz this round.${due.size ? " Gold is still to do today." : ""}`
    : `One petal for each juz.${weak.size ? " Orange petals need the most work." : ""}`;
}

function draw() {
  const pages = setup.memorizedPages(state), inJuz = setup.juzPages(state.juz);
  for (let j = 1; j <= 30; j++) $(`juz-${j}`).setAttribute("aria-pressed", state.juz.includes(j));
  $("all").textContent = state.juz.length === 30 ? "Clear all" : "Select all";
  SURAHS.forEach(([, from, to], i) => {
    const covered = setup.isCovered(i + 1, inJuz), box = $(`surah-${i + 1}`);
    box.checked = covered || state.surahs.includes(i + 1);
    box.disabled = covered;
    $(`row-${i + 1}`).querySelector("small").textContent = covered ? "In your juz" : from === to ? `Page ${from}` : `Pages ${from}–${to}`;
  });

  for (const r of document.querySelectorAll("[name=strength]")) r.checked = r.value === state.strength;
  const chosen = setup.portions(state).join();
  if ($("weak").dataset.for !== chosen) {
    $("weak").dataset.for = chosen;
    $("weak").innerHTML = setup.portions(state).map(id => `<button type="button" data-id="${id}">${setup.portionName(id)}</button>`).join("");
  }
  for (const b of $("weak").children) b.setAttribute("aria-pressed", state.weak.includes(b.dataset.id));

  $("marked").textContent = state.weak.length ? `Marked as weak: ${weakNames()}` : "Nothing marked as weak";

  $("minutes").textContent = `${state.minutes} min`;
  $("less").disabled = state.minutes <= 5; $("more").disabled = state.minutes >= 240;
  for (const [d] of DAYS) $(`day-${d}`).setAttribute("aria-pressed", state.days.includes(d));

  for (const r of document.querySelectorAll("[name=goal]")) r.checked = r.value === state.goal;
  if (pages.length) {
    const daily = setup.dailyPages(state), need = setup.minutesNeeded(state), round = schedule.fullRound(state), best = setup.suggestedPages(state);
    const span = `${count(round.sessions, "session")}, about ${count(round.weeks, "week")}`;
    $("pages").textContent = count(daily, "page");
    $("fewer").disabled = daily <= 1; $("extra").disabled = daily >= pages.length;
    const over = need > state.minutes;
    $("fit").className = over ? "over" : "";
    $("fit").textContent = over
      ? `That may take about ${need} minutes, and you have ${state.minutes}. Fewer pages will be easier to keep up.`
      : `About ${count(need, "minute")} a session. You’d go around all ${count(pages.length, "page")} in ${span}.`;
    $("suggest").hidden = daily === best;
    $("suggest").textContent = `Use the suggested ${count(best, "page")}`;
    const parts = [state.juz.length === 30 ? "The whole Quran" : state.juz.length ? count(state.juz.length, "juz", "juz") : "",
      setup.portions(state).filter(id => id[0] === "s").length ? count(setup.portions(state).filter(id => id[0] === "s").length, "surah") : ""].filter(Boolean);
    const days = state.days.length === 7 ? "every day" : DAYS.filter(([d]) => state.days.includes(d)).map(d => d[1]).join(", ");
    $("summary").innerHTML = [
      ["memorized", "Memorized", `${parts.join(" and ")} (${count(pages.length, "page")})`],
      ["strength", "Overall strength", STRENGTH[state.strength] || ""],
      ["strength", "Weak parts", state.weak.length ? weakNames() : "None marked"],
      ["time", "Time", `${state.minutes} minutes, ${days}`],
      ["goals", "Goal", `${GOAL[state.goal] || ""}, ${count(daily, "page")} a session`],
    ].map(([to, term, text]) => `<div><dt>${term}</dt><dd>${text}</dd><button type="button" class="link" data-edit="${to}" aria-label="Edit ${term.toLowerCase()}">Edit</button></div>`).join("");
  }
  drawAccount();
  if (state.done && state.start && pages.length && state.days.length) drawPlan();
  drawFlower(pages);
}

const dateText = (day, options) => schedule.toDate(day).toLocaleDateString("en", options);
const shortDay = day => day === drawnOn ? "Today" : day === schedule.addDays(drawnOn, 1) ? "Tomorrow"
  : dateText(day, { weekday: "short", day: "numeric", month: "short" });

const revisedThisRound = () => {
  const mine = new Set(setup.memorizedPages(state));
  const { began } = schedule.currentRound(state, log, drawnOn);
  return new Set([...schedule.revisedInOrder(log, began, schedule.addDays(drawnOn, 1))].filter(p => mine.has(p)));
};

function drawPlan() {
  const list = schedule.upcoming(state, log, drawnOn, shown + 1);
  const first = list[0], isToday = first.day === drawnOn;
  const size = session => `${count(schedule.pageCount(session), "page")}, about ${count(schedule.minutesFor(state, session), "minute")}`;
  $("day").textContent = isToday ? "Today’s revision" : "No revision today";
  $("total").textContent = isToday ? `${dateText(drawnOn, { weekday: "long", day: "numeric", month: "long" })}. ${size(first)}.`
    : `Your next session is ${shortDay(first.day) === "Tomorrow" ? "tomorrow" : `on ${dateText(first.day, { weekday: "long", day: "numeric", month: "long" })}`}.`;
  // Rebuild the ticks only when the session changes, so focus stays on the one just pressed
  const key = isToday ? JSON.stringify([first.day, first.main, first.weak, state.juz, state.surahs]) : "";
  if ($("today").dataset.for !== key) {
    $("today").dataset.for = key;
    const part = (pages, title, kind) => pages.length ? `${title}${progress.chunks(state, pages).map(c =>
      `<label class="part ${kind}"><input type="checkbox" id="done-${c.from}" data-pages="${c.list}"><b>${c.name}</b><span>${c.pages}, ${c.juz}</span></label>`).join("")}` : "";
    $("today").innerHTML = isToday ? part(first.main, "<h3>Next in order</h3>", "") + part(first.weak,
      `<p class="why">Extra practice, because you marked ${weakNames(state.weak.filter(id => setup.portionPages(id).some(p => first.weak.includes(p))))} as weak. <button type="button" class="link" id="why">Change this</button></p>`, "extra") : "";
  }
  for (const box of $("today").querySelectorAll("input")) box.checked = progress.isDone(log, drawnOn, box.dataset.pages.split(",").map(Number));
  const missed = schedule.missedBefore(state, log, drawnOn);
  const before = Object.keys(log.days).filter(day => day < drawnOn).sort().at(-1);
  const sessions = missed === 1 ? "a session" : count(missed, "session");
  $("moved").textContent = missed
    ? `You missed ${sessions}, and that’s okay. You’ll pick up where you stopped${isToday ? "" : " in your next session"}, with nothing extra added.`
    : isToday && before && before >= state.start && progress.dayStatus(log, before) === "some" ? "What you didn’t get to last time comes first today." : "";
  const complete = isToday && progress.isDone(log, drawnOn, [...first.main, ...first.weak]);
  const after = list[1] && dateText(list[1].day, { weekday: "long", day: "numeric", month: "long" });
  const whole = complete && revisedThisRound().size === setup.memorizedPages(state).length;
  $("finished").textContent = complete ? `${whole ? "Alhamdulillah, you’ve revised everything you’ve memorized." : "Today’s revision is done."} Your next session is ${shortDay(list[1].day) === "Tomorrow" ? "tomorrow" : `on ${after}`}.` : "";

  const all = setup.memorizedPages(state).length, revised = revisedThisRound().size;
  $("revised").textContent = `${revised} of ${count(all, "page")} revised in round ${first.round}`;
  $("meter").firstElementChild.style.width = `${revised / all * 100}%`;
  const WORDS = { all: "finished", some: "partly done", none: "not done", rest: "no session" };
  $("week").innerHTML = [6, 5, 4, 3, 2, 1, 0].map(ago => {
    const day = schedule.addDays(drawnOn, -ago), status = progress.dayStatus(log, day);
    const planned = day >= state.start && state.days.includes(schedule.toDate(day).getDay());
    const kind = status === "none" && !planned ? "rest" : status;
    return `<li class="${kind}${ago ? "" : " now"}"><i></i>${ago ? dateText(day, { weekday: "short" }) : "Today"}<span class="off">: ${kind === "none" && !ago ? "not done yet" : WORDS[kind]}</span></li>`;
  }).join("");
  const finished = progress.finishedSessions(log);
  $("tally").textContent = finished ? `${count(finished, "session")} finished so far` : "Finished sessions will fill in here.";
  const line = (pages, kind) => schedule.describe(state, pages).map(r => `<p class="${kind}">${r.name} <small>${r.pages}</small></p>`).join("");
  $("next-days").innerHTML = (isToday ? list.slice(1) : list.slice(0, shown)).map(x =>
    `<li><b>${shortDay(x.day)}</b><div>${line(x.main, "")}${line(x.weak, "extra")}</div></li>`).join("");
  $("round").textContent = whole ? "" : `If you keep to this plan, you’ll finish round ${first.round} on ${
    dateText(schedule.roundEnds(state, log, drawnOn), { day: "numeric", month: "long", year: "numeric" })}.`;
}

const SAVED = { saving: "Saving to your account…", offline: "You’re offline. Your progress is safe on this device and will be saved to your account when you’re back.",
  failed: "We couldn’t save to your account just now. Your progress is safe on this device, and we’ll keep trying.", expired: "You’ve been signed out, so new progress is only on this device." };
let asking = ""; // "sign-out" or "delete" while waiting for a yes
function drawAccount() {
  const me = account.session(), { status } = account, safe = text => text.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  $("have").hidden = !!me || state.done;
  const stop = AHEAD || view === "account" ? "" : status === "expired" ? `${SAVED.expired} <button type="button" class="link">Sign in again</button>`
    : status === "choose" ? `This device and your account have different plans. <button type="button" class="link">Choose one</button>` : "";
  if ($("alert").innerHTML !== stop) $("alert").innerHTML = stop;
  $("alert").hidden = !stop;
  $("saved").innerHTML = me ? `${status === "saved" ? "Saved to" : "Signed in as"} ${safe(me.email)}. <button type="button" class="link">Your account</button>`
    : `Saved on this device only. <button type="button" class="link">Sign in to use it on other devices</button>`;

  const button = (act, text, kind = "") => `<button type="button" data-act="${act}" class="${kind}">${text}</button>`;
  const form = email => `<form><label for="email">Your email</label><input id="email" type="email" autocomplete="email" required value="${safe(email)}"><button class="main">Email me a link</button></form>`;
  const about = ({ setup: s, log: l }) => `${count(setup.memorizedPages(s).length, "page")} memorized, ${count(progress.finishedSessions(l), "session")} finished`;
  let title, html;
  if (AHEAD) [title, html] = ["Your account", "<p>Accounts are turned off in this preview.</p>"];
  else if (account.arrival) [title, html] = ["Is this you?", `<p>This link signs you in as <b>${safe(account.arrival.email)}</b>. Your plan will be saved to that account.</p><div class="row">${button("accept", "Yes, sign me in", "main")}${button("decline", "No, that’s not me")}</div>`];
  else if (me && status === "choose" && account.choices) [title, html] = ["Which plan do you want to keep?", `<p>This device and your account each have one. You can only keep one, and the other will be gone.</p><div class="pick">
    <button type="button" data-act="keep-account">The one in my account<span>${about(account.choices.theirs)}</span></button><button type="button" data-act="keep-device">The one on this device<span>${about(account.choices.mine)}</span></button></div>`];
  else if (me && status === "expired" && !account.asked()) [title, html] = ["Sign in again", `<p>${SAVED.expired} Sign in to save it to your account again.</p>${form(me.email)}<div class="row">${button("sign-out", "Stay signed out", "link")}</div>`];
  else if (account.asked() && (!me || status === "expired")) [title, html] = ["Check your email", `<p>We sent a link to <b>${safe(account.asked())}</b>. Open it on the device you want to use. It can take a minute, so check your spam folder too.</p><form data-paste><label for="link">Did it open in a different browser?</label><p>In the email, press and hold the link, copy it, and paste it here. If you’ve already opened it, ask for a new one first.</p><input id="link" type="url" autocomplete="off" required placeholder="Paste the link"><button>Sign in here</button></form><div class="row">${button("again", "Send another or change email", "link")}</div>`];
  else if (me && asking === "sign-out") [title, html] = ["Sign out?", `<p>Your plan stays in your account, and comes off this device until you sign in again.</p><div class="row">${button("sign-out", "Sign out", "main")}${button("cancel", "Stay signed in")}</div>`];
  else if (me && asking === "delete") [title, html] = ["Delete your account?", `<p>This deletes your email and the progress saved in your account, and can’t be undone. The plan on this device stays.</p><div class="row">${button("delete", "Delete my account", "main")}${button("cancel", "Keep my account")}</div>`];
  else if (me) [title, html] = ["Your account", `<p>Signed in as <b>${safe(me.email)}</b></p><p>${status !== "saved" ? SAVED[status] ?? "" : hasPlan({ setup: state, log }) ? `Everything is saved to your account: ${about({ setup: state, log })}.` : "There’s no plan in your account yet. If you made one in another browser or on another device, open HifdhHabit there and sign in with this email. It will then show up here."}</p><div class="row">${button("go", state.done ? "Go to my plan" : "Set up my plan", "main")}</div><div class="row">${button("ask-sign-out", "Sign out", "link")}${button("ask-delete", "Delete my account", "link")}</div>`];
  else [title, html] = ["Take your plan with you", `<p>Sign in with your email to keep your progress safe and use it on all your devices. There’s no password, and you can keep using HifdhHabit without an account.</p>${form("")}`];
  // Leave the page alone unless something changed, so typing and focus aren't lost
  if ($("account").dataset.for !== title + html) {
    const inside = $("account-body").contains(document.activeElement);
    $("account").dataset.for = title + html; $("who").textContent = title; $("account-body").innerHTML = html;
    if (inside) $("who").focus({ preventScroll: true });
    if (view === "account") { document.querySelector("main").scrollTop = 0; scrollTo(0, 0); }
  }
}

// After a change to the setup, judge today's ticks against the new session
const keepToday = () => {
  const session = state.done && log.days[drawnOn] && schedule.upcoming(state, log, drawnOn, 1)[0];
  if (session?.day === drawnOn) log = progress.mark(log, drawnOn, [], true, session);
};
const change = part => { Object.assign(state, part); if (part.goal) state.gentle = part.goal === "rebuild" ? today() : null; state.weak = state.weak.filter(id => setup.portions(state).includes(id)); $("error").textContent = ""; keepToday(); save(); draw(); };

// Each step has its own address, so the browser's Back button works
function show(focus = true) {
  let want = location.hash.slice(1);
  if (!VIEWS.includes(want)) want = state.done ? "plan" : setup.firstUnfinished(state) || "goals";
  const stuck = setup.firstUnfinished(state);
  if (stuck && VIEWS.indexOf(want) > VIEWS.indexOf(stuck)) want = stuck;
  if (["plan", "setup"].includes(want) && !state.done) want = "goals";
  if (location.hash === "#account") want = "account";
  view = want;
  // This entry's screen isn't available any more: step back to one that is, rather than showing a screen twice
  const trail = history.state?.trail ?? [view];
  if (trail.length > 1 && trail.at(-1) !== view) return history.go(-1);
  setEntry([...trail.slice(0, -1), view]);
  for (const v of VIEWS) $(v).hidden = v !== view;
  drawnOn = today();
  settle();
  const n = VIEWS.indexOf(view), ready = n >= setup.STEPS.length;
  document.body.classList.toggle("done", ready && state.done);
  $("where").textContent = ready ? "" : `Step ${n + 1} of ${setup.STEPS.length}`;
  $("where").hidden = ready;
  $("bar").hidden = ready;
  $("bar").firstElementChild.style.width = `${(n + 1) / (setup.STEPS.length + 1) * 100}%`;
  $("other").hidden = !ready;
  $("other").href = view === "plan" ? "#setup" : state.done ? "#plan" : "#memorized";
  $("other").textContent = view === "plan" ? "Setup" : state.done ? "My plan" : "Back";
  asking = ""; $("account-note").textContent = "";
  $("nav").hidden = ready;
  $("back").hidden = n === 0 || state.done;
  $("next").textContent = state.done ? "Save changes" : view === "goals" ? "Make my plan" : "Continue";
  $("error").textContent = "";
  drawReset(false);
  draw();
  if (focus) { document.querySelector("main").scrollTop = 0; scrollTo(0, 0); $(view).querySelector("h1").focus({ preventScroll: true }); }
}
// Browser history. Each entry remembers the trail of screens that led to it, and no screen is on a trail twice.
let landing = null;
const setEntry = trail => history.replaceState({ trail }, "", `#${trail.at(-1)}`);
const open = to => { history.pushState({ trail: [...history.state.trail, to] }, "", `#${to}`); show(); };
function backTo(to) {
  const { trail } = history.state, at = trail.indexOf(to);
  if (at >= 0 && at < trail.length - 1) history.go(at - trail.length + 1);
  else { setEntry([...trail.slice(0, -1), to]); show(); }
}
// Finished with everything so far: drop it, so Back from here leaves the app
function startAt(to) {
  const { trail } = history.state;
  if (trail.length > 1) { landing = to; history.go(1 - trail.length); }
  else { setEntry([to]); show(); }
}

function drawReset(asking) {
  $("reset").innerHTML = asking
    ? `<span>Erase your setup and progress${account.session() ? " on all your devices" : " on this device"}?</span><button type="button" data-reset="yes">Erase it</button><button type="button" data-reset="no">Keep it</button>`
    : `<button type="button" class="link" data-reset="ask">Start over</button>`;
}

const pressed = (box, fn) => $(box).addEventListener("click", e => { const b = e.target.closest("button"); if (b) fn(b); });
pressed("juz", b => change({ juz: sorted(toggle(state.juz, +b.textContent)) }));
pressed("weak", b => change({ weak: toggle(state.weak, b.dataset.id) }));
pressed("days", b => change({ days: sorted(toggle(state.days, +b.id.slice(4))) }));
pressed("summary", b => open(b.dataset.edit));
pressed("reset", b => {
  if (b.dataset.reset === "yes") { log = progress.blankLog(); change(setup.blank()); startAt("memorized"); }
  else { drawReset(b.dataset.reset === "ask"); $("reset").querySelector("button").focus(); }
});
$("surahs").addEventListener("change", e => change({ surahs: sorted(toggle(state.surahs, +e.target.id.slice(6))) }));
$("all").addEventListener("click", () => change({ juz: state.juz.length === 30 ? [] : JUZ.map((_, i) => i + 1) }));
const tab = surah => { $("juz").hidden = surah; $("surah").hidden = !surah; $("by-juz").setAttribute("aria-pressed", !surah); $("by-surah").setAttribute("aria-pressed", surah); };
$("by-juz").addEventListener("click", () => tab(false));
$("by-surah").addEventListener("click", () => tab(true));
const plain = text => text.toLowerCase().replace(/[^a-z0-9]/g, "");
$("find").addEventListener("input", () => {
  const q = plain($("find").value);
  let hits = 0;
  SURAHS.forEach(([name], i) => { const hit = /^\d+$/.test(q) ? String(i + 1).startsWith(q) : plain(name).includes(q); $(`row-${i + 1}`).hidden = !hit; hits += hit; });
  $("none").hidden = hits > 0;
});
$("strength").addEventListener("change", e => change({ strength: e.target.value }));
$("goals").addEventListener("change", e => change({ goal: e.target.value }));
const minutes = by => change({ minutes: Math.max(5, Math.min(240, state.minutes + by)) });
$("less").addEventListener("click", () => minutes(-5));
$("more").addEventListener("click", () => minutes(5));
const pagesBy = by => change({ pagesPerDay: Math.max(1, setup.dailyPages(state) + by) });
$("fewer").addEventListener("click", () => pagesBy(-1));
$("extra").addEventListener("click", () => pagesBy(1));
$("suggest").addEventListener("click", () => change({ pagesPerDay: null }));
$("back").addEventListener("click", () => backTo(VIEWS[VIEWS.indexOf(view) - 1]));
$("next").addEventListener("click", () => {
  const why = setup.problem(state, view);
  if (why) { $("error").textContent = why; return; }
  if (state.done) backTo("setup");
  else if (view === "goals") { change({ done: true, start: today(), round: { n: 1, began: today() } }); startAt("plan"); }
  else open(VIEWS[VIEWS.indexOf(view) + 1]);
});
pressed("today", () => { open("strength"); $("weak").scrollIntoView({ block: "center" }); });
$("today").addEventListener("change", e => {
  // Revising past midnight still counts for the session on screen
  const session = schedule.upcoming(state, log, drawnOn, 1)[0];
  log = progress.mark(log, drawnOn, e.target.dataset.pages.split(",").map(Number), e.target.checked, session);
  save(); draw();
});
const note = text => { $("account-note").textContent = text; };
for (const box of ["have", "saved", "alert"]) pressed(box, () => open("account"));
$("account-body").addEventListener("submit", async e => {
  e.preventDefault();
  const send = e.target.querySelector("button"), pasting = "paste" in e.target.dataset;
  send.disabled = true; note(pasting ? "Signing you in…" : "Sending…");
  const why = pasting ? await account.pasteLink($("link").value) : await account.askForLink($("email").value);
  send.disabled = false; note(why); drawAccount();
});
pressed("account-body", async b => {
  const act = b.dataset.act;
  if (!act) return;
  if (!["again", "cancel", "go"].includes(act)) b.disabled = true;
  note("");
  if (act === "go") return startAt(state.done ? "plan" : "memorized");
  if (act === "ask-sign-out") asking = "sign-out";
  if (act === "ask-delete") asking = "delete";
  if (act === "cancel") asking = "";
  if (act === "again") account.forgetAsked();
  if (act === "decline") account.decline();
  if (act === "accept") await account.accept();
  if (act === "keep-account" || act === "keep-device") await account.choose(act.slice(5));
  if (act === "sign-out") { const removed = await account.signOut(); asking = ""; note(removed ? "You’re signed out." : "You’re signed out. We couldn’t reach your account, so your plan is still on this device."); }
  if (act === "delete") { const gone = await account.deleteAccount(); asking = ""; note(gone ? "Your account is deleted. Your plan is still on this device." : "We couldn’t delete your account just now. Check your internet and try again."); }
  b.disabled = false;
  drawAccount();
});
$("further").addEventListener("click", () => { shown += 14; draw(); });
$("other").addEventListener("click", e => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return; // opening in a new tab
  e.preventDefault();
  if (view === "plan") open("setup"); else backTo(state.done ? "plan" : "memorized");
});
addEventListener("popstate", () => {
  if (landing) { setEntry([landing]); landing = null; }
  show();
});
// Keep two open tabs in step
addEventListener("storage", e => { if (e.key === KEY || e.key === LOG || e.key === null) { loadAll(); show(false); } else if (Object.values(account.KEYS).includes(e.key)) drawAccount(); });
// Coming back to the page after midnight moves it on to the new day
document.addEventListener("visibilitychange", () => { if (!document.hidden && drawnOn !== today()) { drawnOn = today(); settle(); draw(); } });

// Something came in from the account, or saving to it went well or badly
account.onChange(reload => {
  if (!reload) return drawAccount();
  const was = state.done;
  loadAll();
  if (was !== state.done && view !== "account") show(false); else draw();
});
const arriving = !AHEAD && /(^#|&)(access_token|error_code|error)=/.test(location.hash) ? location.hash.slice(1) : "";
if (arriving) history.replaceState(null, "", "#account"); // keep the sign-in out of the address and history
show(false);
if (!AHEAD) {
  if (arriving) { note("Signing you in…"); account.arrive(arriving).then(why => { if (why) account.forgetAsked(); note(why); drawAccount(); if (why) account.sync(); }); }
  else account.sync();
  addEventListener("online", account.sync);
  document.addEventListener("visibilitychange", () => { if (document.hidden ? account.unsaved() : account.session()) account.sync(); });
  setInterval(() => { if (!document.hidden && account.session()) account.sync(); }, 60000);
}
