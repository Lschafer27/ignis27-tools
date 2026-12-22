// Real World Terminal · the household bits from the Atrium dashboard, rebuilt to run offline: Tasks (due dates, repeats),
// Dinner roulette (a fair pick from your own recipes and meal ideas), House links (your saved links: opened only when
// you click, never fetched) and Writing (daily word counts, a streak, projects and a submissions tracker). No DOM. MIT licence.
import * as D from "./days.js";
import * as R from "./recur.js";

const uid = (p) => p + "-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
const stamp = () => new Date().toISOString();
const text = (v, max = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fail = (m) => { throw new Error(m); };

// ======================================================== tasks
export const emptyTasks = () => [];
function taskFields(v) {
  const t = { title: text(v.title, 120) || fail("Say what needs doing."), due: v.due ? (D.isISO(v.due) ? v.due : fail("The due date isn't a real date.")) : "",
    rule: v.rule || null, notes: String(v.notes ?? "").trim().slice(0, 1000), priority: v.priority === "high" ? "high" : "" };
  if (t.rule) { if (!t.due) fail("A repeating task needs a first due date."); const bad = R.ruleProblem(t.rule); if (bad) fail(`Repeat: ${bad}.`); }
  return t;
}
export function addTask(list, v) { const t = { id: uid("task"), ...taskFields(v), start: v.due || "", done: false, doneOn: "", history: [], modified: stamp() }; list.push(t); return t; }
export function updateTask(list, id, v) {
  const t = list.find((x) => x.id === id) || fail("That task is gone.");
  Object.assign(t, taskFields({ ...t, ...v }), { modified: stamp() });
  if (t.rule && (!t.start || "due" in v)) t.start = t.due;
  return t;
}
/** Ticks a task. A repeating one moves on to its next date after the one it was due (and stays open). */
export function completeTask(list, id, on) {
  const t = list.find((x) => x.id === id) || fail("That task is gone.");
  t.history.push({ on, due: t.due }); if (t.history.length > 200) t.history.shift();
  if (t.rule && t.due) { const n = R.after(t.rule, t.start || t.due, t.due); if (n) { t.due = n; t.modified = stamp(); return t; } }
  t.done = true; t.doneOn = on; t.modified = stamp(); return t;
}
export function reopenTask(list, id) {
  const t = list.find((x) => x.id === id) || fail("That task is gone.");
  const last = t.history.pop();
  if (t.done) { t.done = false; t.doneOn = ""; } else if (last) t.due = last.due;
  t.modified = stamp(); return t;
}
export function removeTask(list, id) { return list.filter((t) => t.id !== id); }
/** overdue / today / soon (next 7 days) / later / someday (no date) / done (newest first). */
export function taskBuckets(list, today) {
  const out = { overdue: [], today: [], soon: [], later: [], someday: [], done: [] }, wk = D.addDays(today, 7);
  for (const t of list) {
    if (t.done) out.done.push(t);
    else if (!t.due) out.someday.push(t);
    else (t.due < today ? out.overdue : t.due === today ? out.today : t.due <= wk ? out.soon : out.later).push(t);
  }
  const byDue = (a, b) => (b.priority === "high") - (a.priority === "high") || a.due.localeCompare(b.due) || a.title.localeCompare(b.title);
  for (const k of ["overdue", "today", "soon", "later"]) out[k].sort(byDue);
  out.someday.sort((a, b) => (b.priority === "high") - (a.priority === "high") || a.title.localeCompare(b.title));
  out.done.sort((a, b) => b.doneOn.localeCompare(a.doneOn));
  return out;
}
/** Dates a task falls on between from and to (a repeating one, from its current due date on). */
export function taskDates(t, from, to) {
  if (t.done || !t.due) return [];
  if (!t.rule) return t.due <= to ? [t.due] : [];
  return R.between(t.rule, t.start || t.due, t.due, to, 40).filter((d) => d >= from || d === t.due);
}

// ======================================================== dinner roulette
export const emptyDinner = () => ({ ideas: [], picks: [] });
export function addIdea(d, name) {
  const n = text(name, 60) || fail("Type a meal idea.");
  if (d.ideas.some((x) => x.name.toLowerCase() === n.toLowerCase())) fail(`"${n}" is already on the wheel.`);
  const i = { id: uid("idea"), name: n }; d.ideas.push(i); return i;
}
/** Everything the wheel can land on: your meal ideas and your recipes, each once. */
export function wheel(d, recipes = []) {
  const seen = new Set(), out = [];
  for (const x of [...d.ideas.map((i) => ({ name: i.name, recipeId: "" })), ...recipes.map((r) => ({ name: r.title, recipeId: r.id }))]) {
    const k = x.name.trim().toLowerCase(); if (!k || seen.has(k)) continue; seen.add(k); out.push(x);
  }
  return out;
}
/** A fair pick that skips the last three picks when there are more than three to choose from. rand() is in [0, 1). */
export function spin(d, recipes, on, rand = Math.random) {
  const all = wheel(d, recipes); if (!all.length) fail("Add a meal idea or a recipe first.");
  const recent = d.picks.slice(-3).map((p) => p.name.toLowerCase());
  const pool = all.length > 3 ? all.filter((x) => !recent.includes(x.name.toLowerCase())) : all;
  const choice = pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
  d.picks.push({ name: choice.name, recipeId: choice.recipeId, date: on }); if (d.picks.length > 60) d.picks.shift();
  return { choice, index: all.findIndex((x) => x.name === choice.name), count: all.length };
}

// ======================================================== links
/** A link worth keeping: http(s) or mailto, written out in full. "example.org" becomes https://example.org/. null otherwise. */
export function safeUrl(input) {
  let s = String(input ?? "").trim(); if (!s) return null;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(s)) return s;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s.replace(/^\/+/, "");
  let u; try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (!u.hostname || (!u.hostname.includes(".") && u.hostname !== "localhost")) return null;
  return u.href;
}
export function addLink(links, v) {
  const url = safeUrl(v.url) || fail("That isn't a web address (it must start with http://, https:// or mailto:).");
  const l = { id: uid("link"), title: text(v.title, 60) || new URL(url.startsWith("mailto:") ? "https://mail/" : url).hostname.replace(/^www\./, "") || url, url, group: text(v.group, 40) || "Links", modified: stamp() };
  links.push(l); return l;
}
export function linkGroups(links) {
  const m = new Map(); for (const l of links) { if (!m.has(l.group)) m.set(l.group, []); m.get(l.group).push(l); }
  return [...m].map(([group, items]) => ({ group, items }));
}

// ======================================================== writing
export const emptyWriting = () => ({ goal: 500, projects: [], days: [], subs: [] });
export function addProject(w, v) {
  const target = v.target === "" || v.target == null ? 0 : Number(v.target);
  if (!Number.isInteger(target) || target < 0 || target > 10_000_000) fail("The word target must be a whole number.");
  const p = { id: uid("wp"), title: text(v.title, 80) || fail("Name the project."), target, status: v.status || "drafting", modified: stamp() }; w.projects.push(p); return p;
}
/** Logs words written on a day (adds to what's there for that day and project). */
export function logWords(w, date, words, project = "") {
  if (!D.isISO(date)) fail("Pick a real date.");
  const n = Number(words);
  if (!Number.isInteger(n) || n === 0 || Math.abs(n) > 200_000) fail("Words must be a whole number, like 750.");
  let d = w.days.find((x) => x.date === date && x.project === project);
  if (!d) { d = { date, project, words: 0 }; w.days.push(d); }
  d.words = Math.max(0, d.words + n);
  if (!d.words) w.days = w.days.filter((x) => x !== d);
  return d;
}
export const wordsOn = (w, date) => w.days.filter((d) => d.date === date).reduce((s, d) => s + d.words, 0);
export const projectWords = (w, id) => w.days.filter((d) => d.project === id).reduce((s, d) => s + d.words, 0);
/** Days in a row with any words, ending today (or yesterday, if nothing yet today). */
export function writingStreak(w, today) {
  const have = new Set(w.days.filter((d) => d.words > 0).map((d) => d.date));
  let d = have.has(today) ? today : D.addDays(today, -1), n = 0;
  while (have.has(d)) { n++; d = D.addDays(d, -1); }
  return n;
}
/** Words per day for the n days ending today, oldest first. */
export const lastDays = (w, today, n = 14) => Array.from({ length: n }, (_, i) => { const date = D.addDays(today, i - n + 1); return { date, words: wordsOn(w, date) }; });
export const SUB_STATES = ["sent", "accepted", "rejected", "withdrawn"];
export function addSub(w, v) {
  const s = { id: uid("sub"), piece: text(v.piece, 80) || fail("Which piece did you send?"), venue: text(v.venue, 80) || fail("Where did you send it?"),
    sent: D.isISO(v.sent) ? v.sent : fail("Pick the date you sent it."), status: SUB_STATES.includes(v.status) ? v.status : "sent", replied: "", notes: text(v.notes, 300), modified: stamp() };
  w.subs.push(s); return s;
}
export function setSubStatus(w, id, status, on) {
  const s = w.subs.find((x) => x.id === id) || fail("That submission is gone.");
  if (!SUB_STATES.includes(status)) fail("Unknown status.");
  s.status = status; s.replied = status === "sent" ? "" : on; s.modified = stamp(); return s;
}
export const daysOut = (s, today) => D.daysBetween(s.sent, s.status === "sent" ? today : s.replied || today);
export function subSummary(w) {
  const c = { sent: 0, accepted: 0, rejected: 0, withdrawn: 0 }; for (const s of w.subs) c[s.status]++;
  const decided = c.accepted + c.rejected;
  return { ...c, total: w.subs.length, out: c.sent, acceptRate: decided ? Math.round((c.accepted / decided) * 100) : null };
}

// ======================================================== quick add for these apps
/** "todo call the plumber fri" / "task: ...", "spent 12.50 lunch", "$4 coffee", "earned 200 freelance", "wrote 800 words".
 *  Returns null when the line isn't one of these (the main quick add has its own). */
export function quickMore(input, todayStr, dayOf) {
  const s = String(input ?? "").trim(); if (!s) return null;
  let m = /^(?:todo|to do|task)\s*:?\s+(.+)$/i.exec(s);
  if (m) { const when = dayOf ? dayOf(m[1]) : null; return { kind: "task", title: when?.title || m[1].trim(), due: when?.date || "" }; }
  m = /^(?:spent|spend|paid|bought)\s+(?:[^\d\s.,-]{0,3})?\s*(\d[\d.,]*)\s*(.*)$/i.exec(s) || /^[$£€¥]\s?(\d[\d.,]*)\s+(.*)$/.exec(s);
  if (m) return { kind: "expense", amount: m[1], note: m[2].replace(/^(?:on|for)\s+/i, "").trim(), date: todayStr };
  m = /^(?:earned|got paid|income|received)\s+(?:[^\d\s.,-]{0,3})?\s*(\d[\d.,]*)\s*(.*)$/i.exec(s);
  if (m) return { kind: "income", amount: m[1], note: m[2].replace(/^(?:for|from)\s+/i, "").trim(), date: todayStr };
  m = /^(?:wrote|written|write)\s+(\d{1,6})\s*(?:words?)?\s*(.*)$/i.exec(s);
  if (m) return { kind: "words", words: Number(m[1]), note: m[2].trim(), date: todayStr };
  return null;
}

/** Sample tasks, meal ideas, links and writing, dated around `today`. All examples. */
export function sampleHouse(today) {
  const d = (n) => D.addDays(today, n), tasks = [];
  addTask(tasks, { title: "Renew the car insurance", due: d(-1), priority: "high" });
  addTask(tasks, { title: "Return the library books", due: today });
  addTask(tasks, { title: "Book the chimney sweep", due: d(4) });
  addTask(tasks, { title: "Water the houseplants", due: d(1), rule: { unit: "day", n: 4 } });
  addTask(tasks, { title: "Back up the laptop", due: d(3), rule: { unit: "week", n: 2 } });
  addTask(tasks, { title: "Sort the loft boxes" });
  const done = addTask(tasks, { title: "Post the birthday card", due: d(-3) }); completeTask(tasks, done.id, d(-3));
  const dinner = emptyDinner();
  for (const n of ["Tacos", "Mushroom risotto", "Fish pie", "Stir-fry", "Jacket potatoes", "Pizza night"]) addIdea(dinner, n);
  dinner.picks.push({ name: "Fish pie", recipeId: "", date: d(-2) }, { name: "Tacos", recipeId: "", date: d(-1) });
  const links = [];
  addLink(links, { title: "Bin collection days", url: "https://www.example.org/bins", group: "Around the house" });
  addLink(links, { title: "Energy meter readings", url: "https://www.example.com/meter", group: "Around the house" });
  addLink(links, { title: "School term dates", url: "https://www.example.org/term-dates", group: "Family" });
  addLink(links, { title: "Library account", url: "https://library.example.net/", group: "Family" });
  addLink(links, { title: "Email the landlord", url: "mailto:landlord@example.com", group: "Contacts" });
  const w = emptyWriting(); w.goal = 500;
  const novel = addProject(w, { title: "The lighthouse novel", target: 80000, status: "drafting" }), story = addProject(w, { title: "Short story: Low tide", target: 4000, status: "editing" });
  const counts = [620, 0, 480, 910, 300, 0, 0, 750, 520, 640, 0, 1100, 450, 380];
  counts.forEach((n, i) => { if (n) logWords(w, d(i - counts.length + 1), n, i % 4 === 3 ? story.id : novel.id); });
  logWords(w, d(-40), 24000, novel.id); logWords(w, d(-41), 3200, story.id);
  addSub(w, { piece: "Low tide (earlier draft)", venue: "Example Quarterly", sent: d(-75), status: "sent" });
  const r = addSub(w, { piece: "Harbour poems", venue: "Example Review", sent: d(-120) }); setSubStatus(w, r.id, "rejected", d(-60));
  const a = addSub(w, { piece: "The ferryman (flash)", venue: "Example Small Press", sent: d(-90) }); setSubStatus(w, a.id, "accepted", d(-30));
  return { tasks, dinner, links, writing: w };
}
