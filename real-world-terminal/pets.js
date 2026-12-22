// Real World Terminal · Pets (ported from the Habitat prototype): pets, feeding, enclosure readings, weights, health records
// and reminders. DOM-free so it can be tested in Node. Nothing in here knows anything about animal care: every target, dose,
// food and schedule is a value the owner typed. The app ships no care data. MIT licence.
import * as D from "./days.js";
import * as R from "./recur.js";

export const APP = "Pets";
export const SCHEMA = 2;
export const KINDS = [["cat", "Cat"], ["dog", "Dog"], ["lizard", "Lizard or gecko"], ["snake", "Snake"], ["turtle", "Turtle or tortoise"], ["fish", "Fish"], ["bird", "Bird"], ["rodent", "Small mammal"], ["rabbit", "Rabbit"], ["frog", "Amphibian"], ["insect", "Invertebrate"], ["other", "Other"]];
export const KIND_IDS = KINDS.map((k) => k[0]);
export const WEIGHT_UNITS = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };
export const HEALTH_KINDS = ["visit", "medication", "vaccination"];
export const LIMITS = { pets: 40, perLog: 5000, params: 12, text: 2000, photoChars: 400_000 };
export const NO_ADVICE = "Pets gives no veterinary or species-care advice and ships no care data. Every target range, food, dose and schedule here is what you typed. Ask your vet.";

// ---------- empty household and ids ----------
export function emptyHousehold() {
  return { seq: 1, units: "g", example: false, owner: { name: "", phone: "", vet: "", vetPhone: "", emergency: "", notes: "" },
    pets: [], feeds: [], fed: [], params: [], readings: [], weights: [], health: [], reminders: [] };
}
export function nextId(h, prefix) { return `${prefix}${h.seq++}`; }
const text = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const num = (v) => { if (v === "" || v == null) return null; const n = typeof v === "number" ? v : Number(String(v).trim().replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
function need(cond, msg) { if (!cond) throw new Error(msg); }
function dateField(v, label, optional = false) {
  if (optional && (v == null || v === "")) return null;
  need(D.isISO(v), `${label} must be a real date (YYYY-MM-DD).`);
  return v;
}
export function petOf(h, id) { return h.pets.find((p) => p.id === id) || null; }

// ---------- pets ----------
export function cleanPet(v) {
  const name = text(v.name, 40);
  need(name, "Give the pet a name.");
  need(KIND_IDS.includes(v.kind), "Choose what kind of animal it is.");
  const born = dateField(v.born, "Date of birth", true);
  if (v.photo != null && v.photo !== "") need(typeof v.photo === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(v.photo) && v.photo.length <= LIMITS.photoChars, "That photo can't be kept (it must be a small JPEG, PNG or WebP).");
  return { name, kind: v.kind, species: text(v.species, 60), sex: text(v.sex, 20), born, markings: text(v.markings, 120), chip: text(v.chip, 40),
    sitter: text(v.sitter, LIMITS.text), photo: v.photo || null, magnet: Number.isInteger(v.magnet) ? v.magnet % 8 : 0 };
}
export function addPet(h, v) {
  need(h.pets.length < LIMITS.pets, `Up to ${LIMITS.pets} pets.`);
  const p = { id: nextId(h, "p"), ...cleanPet({ magnet: h.pets.length, ...v }) };
  h.pets.push(p);
  return p;
}
export function updatePet(h, id, v) { const p = petOf(h, id); need(p, "That pet is gone."); Object.assign(p, cleanPet({ ...p, ...v })); return p; }
/** Removes the pet and every record that belongs to it. Returns how many records went with it. */
export function removePet(h, id) {
  const before = count(h);
  h.pets = h.pets.filter((p) => p.id !== id);
  const feeds = new Set(h.feeds.filter((f) => f.pet === id).map((f) => f.id));
  h.feeds = h.feeds.filter((f) => f.pet !== id);
  h.fed = h.fed.filter((x) => !feeds.has(x.feed));
  for (const k of ["params", "readings", "weights", "health", "reminders"]) h[k] = h[k].filter((x) => x.pet !== id);
  return before - count(h) - 1;
}
function count(h) { return h.pets.length + h.feeds.length + h.fed.length + h.params.length + h.readings.length + h.weights.length + h.health.length + h.reminders.length; }
export function ageText(born, today) {
  if (!born || born > today) return "";
  const p = D.parseISO(born), q = D.parseISO(today);
  let m = (q.y - p.y) * 12 + (q.m - p.m) - (q.d < p.d ? 1 : 0);
  if (m < 1) { const d = D.daysBetween(born, today); return d < 14 ? `${d} days` : `${Math.floor(d / 7)} weeks`; }
  const y = Math.floor(m / 12); m -= y * 12;
  return [y && `${y} yr`, m && `${m} mo`].filter(Boolean).join(" ");
}

// ---------- repeat rules typed into a form ----------
/** Form values {every, unit, days?, until?} -> a rule. "every 3 days", "every 2 weeks on Mon,Thu", "every 1 month". */
export function ruleFrom(v) {
  const n = Number(v.every);
  need(Number.isInteger(n) && n >= 1 && n <= R.MAX_N, `"Every" must be a whole number from 1 to ${R.MAX_N}.`);
  const rule = { unit: v.unit, n };
  if (v.unit === "week" && v.days?.length) rule.days = [...new Set(v.days.map(Number))].sort((a, b) => a - b);
  if (v.until) rule.until = v.until;
  const bad = R.ruleProblem(rule);
  need(!bad, `Repeat: ${bad}.`);
  return rule;
}

// ---------- feeding ----------
export function cleanFeed(v) {
  const label = text(v.label, 40) || "Feed";
  need(D.isISO(v.start), "The schedule needs a start date.");
  if (v.time) need(D.isHHMM(v.time), "Time must be like 07:30.");
  const bad = R.ruleProblem(v.rule);
  need(!bad, `Repeat: ${bad}.`);
  if (v.rule.until) need(v.rule.until >= v.start, "The end date is before the start.");
  return { label, food: text(v.food, 80), amount: text(v.amount, 60), time: v.time || "", start: v.start, rule: v.rule, notes: text(v.notes, 300) };
}
export function addFeed(h, pet, v) { need(petOf(h, pet), "Pick a pet first."); const f = { id: nextId(h, "f"), pet, ...cleanFeed(v) }; h.feeds.push(f); return f; }
export function updateFeed(h, id, v) { const f = h.feeds.find((x) => x.id === id); need(f, "That feeding is gone."); Object.assign(f, cleanFeed({ ...f, ...v })); return f; }
export function removeFeed(h, id) { h.feeds = h.feeds.filter((f) => f.id !== id); h.fed = h.fed.filter((x) => x.feed !== id); }
export function fedEntry(h, feedId, date) { return h.fed.find((x) => x.feed === feedId && x.date === date) || null; }
/** Tick or untick "fed" for a feeding on a date. Returns the new state (true = fed). */
export function setFed(h, feedId, date, fed, time = "", note = "") {
  const f = h.feeds.find((x) => x.id === feedId);
  need(f, "That feeding is gone.");
  need(D.isISO(date), "Pick a date.");
  const had = fedEntry(h, feedId, date);
  if (fed && !had) { need(h.fed.length < LIMITS.perLog * 4, "The feeding history is full; export and trim it."); h.fed.push({ id: nextId(h, "x"), feed: feedId, pet: f.pet, date, time: D.isHHMM(time) ? time : "", note: text(note, 200) }); }
  if (!fed && had) h.fed = h.fed.filter((x) => x !== had);
  return fed;
}
/** Feedings that fall on a date, for one pet or all, each with whether it is ticked. Sorted by time. */
export function feedsOn(h, date, pet = null) {
  return h.feeds.filter((f) => (!pet || f.pet === pet) && R.occursOn(f.rule, f.start, date))
    .map((f) => ({ feed: f, pet: petOf(h, f.pet), done: fedEntry(h, f.id, date) }))
    .sort((a, b) => (a.feed.time || "99").localeCompare(b.feed.time || "99") || a.pet.name.localeCompare(b.pet.name));
}
/** Last n days of one feeding: each day it was due, and whether it was ticked. Also ticks on days it wasn't due. */
export function feedHistory(h, feedId, today, days = 14) {
  const f = h.feeds.find((x) => x.id === feedId), from = D.addDays(today, -(days - 1)), out = [];
  for (let d = from; d <= today; d = D.addDays(d, 1)) {
    const due = d >= f.start && R.occursOn(f.rule, f.start, d), done = fedEntry(h, f.id, d);
    out.push({ date: d, due, done: !!done, time: done?.time || "" });
  }
  return out;
}

// ---------- enclosure targets and readings ----------
export function cleanParam(v) {
  const name = text(v.name, 40);
  need(name, "Name the measurement (for example Warm side).");
  const min = num(v.min), max = num(v.max);
  need(!Number.isNaN(min) && !Number.isNaN(max), "Targets must be numbers, or left empty.");
  if (min != null && max != null) need(min <= max, "The low target is above the high target.");
  return { name, unit: text(v.unit, 12), min, max };
}
export function addParam(h, pet, v) {
  need(petOf(h, pet), "Pick a pet first.");
  need(h.params.filter((p) => p.pet === pet).length < LIMITS.params, `Up to ${LIMITS.params} measurements per pet.`);
  const p = { id: nextId(h, "m"), pet, ...cleanParam(v) }; h.params.push(p); return p;
}
export function updateParam(h, id, v) { const p = h.params.find((x) => x.id === id); need(p, "That measurement is gone."); Object.assign(p, cleanParam({ ...p, ...v })); return p; }
export function removeParam(h, id) { h.params = h.params.filter((p) => p.id !== id); for (const r of h.readings) delete r.values[id]; h.readings = h.readings.filter((r) => Object.keys(r.values).length || r.note); }

/**
 * Where a value sits against the owner's own target range. Both ends are inclusive.
 * Returns { state: "ok" | "low" | "high" | "none", text } - "none" when no target is set.
 */
export function rangeStatus(value, param) {
  const { min, max, unit = "" } = param, u = unit ? ` ${unit}` : "";
  if (value == null || !Number.isFinite(value)) return { state: "none", text: "no reading" };
  if (min == null && max == null) return { state: "none", text: "no target set" };
  if (min != null && value < min) return { state: "low", text: `below your target (${fmtNum(min)}${u} or more)` };
  if (max != null && value > max) return { state: "high", text: `above your target (${fmtNum(max)}${u} or less)` };
  return { state: "ok", text: "within your target" };
}
export function targetText(param) {
  const u = param.unit ? ` ${param.unit}` : "";
  if (param.min != null && param.max != null) return `${fmtNum(param.min)}-${fmtNum(param.max)}${u}`;
  if (param.min != null) return `${fmtNum(param.min)}${u} or more`;
  if (param.max != null) return `${fmtNum(param.max)}${u} or less`;
  return "no target";
}
export function addReading(h, pet, v) {
  need(petOf(h, pet), "Pick a pet first.");
  const date = dateField(v.date, "Date");
  if (v.time) need(D.isHHMM(v.time), "Time must be like 19:30.");
  const values = {};
  for (const p of h.params.filter((x) => x.pet === pet)) {
    const n = num(v.values?.[p.id]);
    need(!Number.isNaN(n), `${p.name}: that isn't a number.`);
    if (n != null) values[p.id] = n;
  }
  need(Object.keys(values).length || text(v.note), "Enter at least one value or a note.");
  need(h.readings.length < LIMITS.perLog, "The readings log is full; export and trim it.");
  const r = { id: nextId(h, "r"), pet, date, time: v.time || "", values, note: text(v.note, 300) };
  h.readings.push(r);
  return r;
}
export function removeReading(h, id) { h.readings = h.readings.filter((r) => r.id !== id); }
export function readingsOf(h, pet) { return h.readings.filter((r) => r.pet === pet).sort((a, b) => b.date.localeCompare(a.date) || (b.time || "").localeCompare(a.time || "")); }
/** Newest value of each measurement for a pet, with its range status. */
export function latestReadings(h, pet) {
  const rs = readingsOf(h, pet);
  return h.params.filter((p) => p.pet === pet).map((p) => {
    const r = rs.find((x) => x.values[p.id] != null);
    const value = r ? r.values[p.id] : null;
    return { param: p, value, date: r?.date || null, status: rangeStatus(value, p) };
  });
}

// ---------- weight ----------
export function toGrams(value, unit) { need(WEIGHT_UNITS[unit], `Unknown unit ${unit}.`); return value * WEIGHT_UNITS[unit]; }
export function fromGrams(g, unit) { return g / WEIGHT_UNITS[unit]; }
export function fmtWeight(g, unit) {
  if (g == null) return "-";
  const v = fromGrams(g, unit), dp = unit === "g" ? (v < 10 ? 1 : 0) : unit === "kg" ? 2 : unit === "oz" ? 1 : 2;
  return `${fmtNum(+v.toFixed(dp))} ${unit}`;
}
export function addWeight(h, pet, v) {
  need(petOf(h, pet), "Pick a pet first.");
  const date = dateField(v.date, "Date"), n = num(v.value);
  need(n != null && !Number.isNaN(n) && n > 0, "Weight must be a number above zero.");
  const grams = toGrams(n, v.unit || h.units);
  need(grams < 2_000_000, "That weight is too large to be right.");
  need(h.weights.length < LIMITS.perLog, "The weight log is full.");
  const w = { id: nextId(h, "w"), pet, date, grams: +grams.toFixed(3), note: text(v.note, 200) };
  h.weights.push(w);
  return w;
}
export function removeWeight(h, id) { h.weights = h.weights.filter((w) => w.id !== id); }
export function weightsOf(h, pet) { return h.weights.filter((w) => w.pet === pet).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)); }

/**
 * Plain summary of a dated series [{date, value}]: count, first, last, min, max, mean, change, and change per week
 * over the whole span. Only arithmetic; it does not say whether a change is good or bad.
 */
export function seriesStats(points) {
  const pts = points.filter((p) => Number.isFinite(p.value) && D.isISO(p.date)).sort((a, b) => a.date.localeCompare(b.date));
  if (!pts.length) return { count: 0 };
  const vals = pts.map((p) => p.value), first = pts[0], last = pts[pts.length - 1];
  const span = D.daysBetween(first.date, last.date), change = last.value - first.value;
  return { count: pts.length, first, last, min: Math.min(...vals), max: Math.max(...vals), mean: vals.reduce((a, b) => a + b, 0) / vals.length,
    change, changePct: first.value ? (change / first.value) * 100 : null, spanDays: span, perWeek: span > 0 ? (change / span) * 7 : null };
}
export function weightStats(h, pet) { return seriesStats(weightsOf(h, pet).map((w) => ({ date: w.date, value: w.grams }))); }
/** Stats for one enclosure measurement, plus how many readings were outside the owner's range. */
export function paramStats(h, paramId) {
  const p = h.params.find((x) => x.id === paramId), rs = h.readings.filter((r) => r.pet === p.pet && r.values[paramId] != null);
  const s = seriesStats(rs.map((r) => ({ date: r.date, value: r.values[paramId] })));
  return { ...s, outside: rs.filter((r) => ["low", "high"].includes(rangeStatus(r.values[paramId], p).state)).length };
}

// ---------- health records (vet visits, medications, vaccinations) ----------
export function cleanHealth(v) {
  need(HEALTH_KINDS.includes(v.kind), "Choose visit, medication or vaccination.");
  const date = dateField(v.date, v.kind === "visit" ? "Visit date" : v.kind === "vaccination" ? "Date given" : "Start date");
  const title = text(v.title, 80);
  need(title, v.kind === "visit" ? "Say what the visit was for." : "Give its name, as on the label or record.");
  const end = dateField(v.end, v.kind === "vaccination" ? "Next due (from your vet)" : "End date", true);
  if (end) need(end >= date, "The second date is before the first.");
  const cost = num(v.cost);
  need(!Number.isNaN(cost) && (cost == null || cost >= 0), "Cost must be a number, or left empty.");
  return { kind: v.kind, date, end, title, who: text(v.who, 80), dose: text(v.dose, 120), notes: text(v.notes, LIMITS.text), cost };
}
export function addHealth(h, pet, v) { need(petOf(h, pet), "Pick a pet first."); need(h.health.length < LIMITS.perLog, "The health log is full."); const r = { id: nextId(h, "h"), pet, ...cleanHealth(v) }; h.health.push(r); return r; }
export function updateHealth(h, id, v) { const r = h.health.find((x) => x.id === id); need(r, "That record is gone."); Object.assign(r, cleanHealth({ ...r, ...v })); return r; }
export function removeHealth(h, id) { h.health = h.health.filter((x) => x.id !== id); }
export function healthOf(h, pet, kind = null) { return h.health.filter((x) => x.pet === pet && (!kind || x.kind === kind)).sort((a, b) => b.date.localeCompare(a.date)); }
/** Medications with no end date, or an end date today or later. */
export function currentMeds(h, pet, today) { return healthOf(h, pet, "medication").filter((m) => m.date <= today && (!m.end || m.end >= today)); }

// ---------- reminders ----------
export function cleanReminder(v) {
  const title = text(v.title, 80);
  need(title, "Say what the reminder is for.");
  need(D.isISO(v.start), "The reminder needs a first date.");
  const bad = R.ruleProblem(v.rule);
  need(!bad, `Repeat: ${bad}.`);
  if (v.rule.until) need(v.rule.until >= v.start, "The end date is before the first date.");
  return { title, start: v.start, rule: v.rule, note: text(v.note, 300) };
}
export function addReminder(h, pet, v) {
  need(pet == null || petOf(h, pet), "That pet is gone.");
  need(h.reminders.length < 500, "Up to 500 reminders.");
  const r = { id: nextId(h, "q"), pet: pet || null, ...cleanReminder(v), covered: null, done: [] };
  h.reminders.push(r);
  return r;
}
/** Editing the schedule keeps the history; ticks before the new start no longer count. */
export function updateReminder(h, id, v) {
  const r = h.reminders.find((x) => x.id === id); need(r, "That reminder is gone.");
  Object.assign(r, cleanReminder({ ...r, ...v }));
  if (r.covered && r.covered < r.start) r.covered = null;
  return r;
}
export function removeReminder(h, id) { h.reminders = h.reminders.filter((x) => x.id !== id); }
/** The date a reminder is next due: the first repeat after the last one marked done. null when it has ended. */
export function nextDue(rem) { return rem.covered ? R.after(rem.rule, rem.start, rem.covered) : R.onOrAfter(rem.rule, rem.start, rem.start); }
/**
 * Mark a reminder done on a date. When it is due or overdue this clears every missed repeat up to that date
 * (a daily reminder ten days late is one tick, not ten); done early, it clears only the next repeat.
 * Returns the date it is next due.
 */
export function completeReminder(h, id, on, skipped = false) {
  const r = h.reminders.find((x) => x.id === id); need(r, "That reminder is gone.");
  need(D.isISO(on), "Pick a date.");
  const due = nextDue(r);
  need(due, "This reminder has ended.");
  const covered = due <= on ? R.onOrBefore(r.rule, r.start, on) : due;
  r.done.push({ on, covered, prev: r.covered, skipped: !!skipped });
  if (r.done.length > 400) r.done.splice(0, r.done.length - 400);
  r.covered = covered;
  return nextDue(r);
}
export function undoComplete(h, id) {
  const r = h.reminders.find((x) => x.id === id); need(r, "That reminder is gone.");
  const last = r.done.pop();
  need(last, "Nothing to undo on this reminder.");
  r.covered = last.prev ?? null;
  return nextDue(r);
}
/**
 * Sort reminders into the due list: overdue (due before today), today, this week (the next 6 days), later.
 * Each item: { rem, pet, due, late (days) }. Ended reminders are left out.
 */
export function dueBuckets(h, today, pet = null) {
  const out = { overdue: [], today: [], week: [], later: [] }, weekEnd = D.addDays(today, 6);
  for (const rem of h.reminders) {
    if (pet && rem.pet && rem.pet !== pet) continue;
    const due = nextDue(rem);
    if (!due) continue;
    const item = { rem, pet: rem.pet ? petOf(h, rem.pet) : null, due, late: Math.max(0, D.daysBetween(due, today)) };
    (due < today ? out.overdue : due === today ? out.today : due <= weekEnd ? out.week : out.later).push(item);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.due.localeCompare(b.due) || a.rem.title.localeCompare(b.rem.title));
  return out;
}
/**
 * What falls on each day of a month, for the paper calendar: reminders still to do (from the next due date on),
 * reminders already marked done, and nothing invented before a reminder's start. Map date -> [{rem, state}].
 */
export function monthPlan(h, monthISO, today, pet = null) {
  const from = D.firstOfMonth(monthISO), to = D.lastOfMonth(monthISO), map = new Map();
  const put = (d, x) => { if (!map.has(d)) map.set(d, []); map.get(d).push(x); };
  for (const rem of h.reminders) {
    if (pet && rem.pet && rem.pet !== pet) continue;
    for (const k of rem.done) if (k.on >= from && k.on <= to) put(k.on, { rem, state: k.skipped ? "skipped" : "done" });
    const due = nextDue(rem);
    if (!due) continue;
    for (const d of R.between(rem.rule, rem.start, D.maxISO(from, due), to, 40)) put(d, { rem, state: d < today ? "overdue" : "due" });
  }
  return map;
}

// ---------- the pet sitter sheet ----------
/** Everything a sitter needs for one pet, from the owner's own records. Plain data; the screen lays it out. */
export function sitterSheet(h, pet, today) {
  const p = petOf(h, pet);
  need(p, "That pet is gone.");
  const weekEnd = D.addDays(today, 13), buckets = dueBuckets(h, today, pet);
  const days = []; for (let d = today; d <= weekEnd; d = D.addDays(d, 1)) days.push(d);
  return {
    pet: p, age: ageText(p.born, today), owner: h.owner,
    feeds: h.feeds.filter((f) => f.pet === pet).sort((a, b) => (a.time || "99").localeCompare(b.time || "99")).map((f) => ({ ...f, when: R.describe(f.rule, f.start), days: days.map((d) => R.occursOn(f.rule, f.start, d)) })),
    days,
    targets: latestReadings(h, pet).map((x) => ({ name: x.param.name, target: targetText(x.param), last: x.value == null ? "" : `${fmtNum(x.value)}${x.param.unit ? ` ${x.param.unit}` : ""}`, lastDate: x.date, status: x.status })),
    meds: currentMeds(h, pet, today),
    weight: weightStats(h, pet).last || null,
    upcoming: [...buckets.overdue, ...buckets.today, ...buckets.week, ...buckets.later.filter((x) => x.due <= weekEnd)],
    lastVisit: healthOf(h, pet, "visit")[0] || null,
  };
}

// ---------- CSV ----------
/** RFC 4180 quoting; text that a spreadsheet would run as a formula gets a leading apostrophe. */
export function csvCell(v) {
  if (v == null) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCSV(header, rows) { return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n"; }
const petName = (h, id) => petOf(h, id)?.name ?? "";
export const CSV_LOGS = [["feeding", "Feeding ticks"], ["readings", "Enclosure readings"], ["weights", "Weights"], ["health", "Vet, medications, vaccinations"], ["reminders", "Reminders done"]];
/** One log as CSV, for one pet or (pet = null) every pet. */
export function logCSV(h, log, pet = null) {
  const mine = (x) => !pet || x.pet === pet;
  if (log === "feeding") {
    const feeds = new Map(h.feeds.map((f) => [f.id, f]));
    return toCSV(["date", "time", "pet", "feeding", "food", "amount", "note"], h.fed.filter(mine).sort((a, b) => a.date.localeCompare(b.date)).map((x) => { const f = feeds.get(x.feed) || {}; return [x.date, x.time, petName(h, x.pet), f.label, f.food, f.amount, x.note]; }));
  }
  if (log === "readings") {
    const params = h.params.filter(mine);
    return toCSV(["date", "time", "pet", ...params.map((p) => `${petName(h, p.pet)}: ${p.name}${p.unit ? ` (${p.unit})` : ""}`), "outside your targets", "note"],
      h.readings.filter(mine).sort((a, b) => a.date.localeCompare(b.date)).map((r) => [r.date, r.time, petName(h, r.pet), ...params.map((p) => r.values[p.id] ?? null),
        params.filter((p) => r.values[p.id] != null && ["low", "high"].includes(rangeStatus(r.values[p.id], p).state)).map((p) => `${p.name} ${rangeStatus(r.values[p.id], p).state}`).join("; "), r.note]));
  }
  if (log === "weights") return toCSV(["date", "pet", "grams", `in ${h.units}`, "note"], h.weights.filter(mine).sort((a, b) => a.date.localeCompare(b.date)).map((w) => [w.date, petName(h, w.pet), w.grams, +fromGrams(w.grams, h.units).toFixed(3), w.note]));
  if (log === "health") return toCSV(["kind", "date", "end or next due", "pet", "name or reason", "clinic or given by", "dose", "cost", "notes"], h.health.filter(mine).sort((a, b) => a.date.localeCompare(b.date)).map((x) => [x.kind, x.date, x.end, petName(h, x.pet), x.title, x.who, x.dose, x.cost, x.notes]));
  if (log === "reminders") {
    const rows = [];
    for (const r of h.reminders.filter((x) => !pet || x.pet === pet)) for (const k of r.done) rows.push([k.on, k.covered, r.pet ? petName(h, r.pet) : "Household", r.title, k.skipped ? "skipped" : "done", R.describe(r.rule, r.start)]);
    return toCSV(["marked on", "repeat it covered", "pet", "reminder", "marked", "schedule"], rows.sort((a, b) => a[0].localeCompare(b[0])));
  }
  throw new Error(`Unknown log ${log}.`);
}

// ---------- saving: validate and migrate ----------
/** null when the household is usable, else the first problem in words. */
export function validateHousehold(h) {
  if (!h || typeof h !== "object" || Array.isArray(h)) return "no household in it";
  if (!Number.isInteger(h.seq) || h.seq < 1) return "bad id counter";
  if (!(h.units in WEIGHT_UNITS)) return "unknown weight unit";
  if (!h.owner || typeof h.owner !== "object") return "owner contact block missing";
  for (const k of ["pets", "feeds", "fed", "params", "readings", "weights", "health", "reminders"]) if (!Array.isArray(h[k])) return `${k} list missing`;
  if (h.pets.length > LIMITS.pets) return "too many pets";
  const ids = new Set(), pets = new Set(h.pets.map((p) => p.id));
  const fresh = (x, what) => { if (typeof x.id !== "string" || !x.id || ids.has(x.id)) return `${what} has a missing or repeated id`; ids.add(x.id); return null; };
  const owned = (x, what) => (pets.has(x.pet) ? null : `${what} ${x.id} belongs to no pet`);
  for (const p of h.pets) {
    const e = fresh(p, "a pet"); if (e) return e;
    try { cleanPet(p); } catch (err) { return `pet ${p.name || p.id}: ${err.message}`; }
  }
  for (const f of h.feeds) { const e = fresh(f, "a feeding") || owned(f, "feeding"); if (e) return e; try { cleanFeed(f); } catch (err) { return `feeding ${f.id}: ${err.message}`; } }
  const feeds = new Set(h.feeds.map((f) => f.id));
  for (const x of h.fed) { const e = fresh(x, "a feeding tick"); if (e) return e; if (!feeds.has(x.feed)) return `feeding tick ${x.id} has no feeding`; if (!D.isISO(x.date)) return `feeding tick ${x.id} has a bad date`; }
  for (const p of h.params) { const e = fresh(p, "a measurement") || owned(p, "measurement"); if (e) return e; try { cleanParam(p); } catch (err) { return `measurement ${p.id}: ${err.message}`; } }
  const params = new Set(h.params.map((p) => p.id));
  for (const r of h.readings) {
    const e = fresh(r, "a reading") || owned(r, "reading"); if (e) return e;
    if (!D.isISO(r.date)) return `reading ${r.id} has a bad date`;
    if (!r.values || typeof r.values !== "object") return `reading ${r.id} has no values`;
    for (const [k, v] of Object.entries(r.values)) { if (!params.has(k)) return `reading ${r.id} names an unknown measurement`; if (!Number.isFinite(v)) return `reading ${r.id} has a value that isn't a number`; }
  }
  for (const w of h.weights) { const e = fresh(w, "a weight") || owned(w, "weight"); if (e) return e; if (!D.isISO(w.date) || !(w.grams > 0)) return `weight ${w.id} is damaged`; }
  for (const x of h.health) { const e = fresh(x, "a health record") || owned(x, "health record"); if (e) return e; try { cleanHealth(x); } catch (err) { return `health record ${x.id}: ${err.message}`; } }
  for (const r of h.reminders) {
    const e = fresh(r, "a reminder"); if (e) return e;
    if (r.pet != null && !pets.has(r.pet)) return `reminder ${r.id} belongs to no pet`;
    try { cleanReminder(r); } catch (err) { return `reminder ${r.title || r.id}: ${err.message}`; }
    if (r.covered != null && !D.isISO(r.covered)) return `reminder ${r.id} has a bad done date`;
    if (!Array.isArray(r.done) || r.done.some((k) => !D.isISO(k.on) || !D.isISO(k.covered))) return `reminder ${r.id} has a damaged history`;
  }
  for (const id of ids) { const n = Number(id.slice(1)); if (Number.isInteger(n) && n >= h.seq) return "id counter is behind the ids"; }
  return null;
}

/**
 * Schema 1 was the first draft: weights kept as { kg } and reminders as { every: "daily"|"weekly"|"monthly"|number, last }.
 * Schema 2 stores grams, and repeat rules as { unit, n }. Older files are upgraded, never dropped.
 */
export function migrate(data, from) {
  if (from !== 1) throw new Error(`no upgrade from schema ${from}`);
  const h = structuredClone(data);
  h.units ??= "kg";
  h.owner ??= emptyHousehold().owner;
  for (const k of ["pets", "feeds", "fed", "params", "readings", "weights", "health", "reminders"]) h[k] ??= [];
  h.weights = h.weights.map((w) => { const { kg, ...rest } = w; return { ...rest, grams: w.grams ?? +(kg * 1000).toFixed(3), note: w.note ?? "" }; });
  const RULES = { daily: { unit: "day", n: 1 }, weekly: { unit: "week", n: 1 }, monthly: { unit: "month", n: 1 } };
  const toRule = (every) => (typeof every === "number" ? { unit: "day", n: every } : RULES[every] ? { ...RULES[every] } : null);
  h.reminders = h.reminders.map((r) => {
    const { every, last, ...rest } = r;
    const rule = r.rule ?? toRule(every);
    if (!rule) throw new Error(`reminder "${r.title}" has an unknown repeat "${every}"`);
    return { ...rest, pet: r.pet ?? null, note: r.note ?? "", rule, covered: r.covered ?? last ?? null, done: r.done ?? (last ? [{ on: last, covered: last, prev: null, skipped: false }] : []) };
  });
  h.feeds = h.feeds.map((f) => ({ ...f, rule: f.rule ?? toRule(f.every) ?? { unit: "day", n: 1 } }));
  for (const f of h.feeds) delete f.every;
  let top = 0;
  for (const k of ["pets", "feeds", "fed", "params", "readings", "weights", "health", "reminders"]) for (const x of h[k]) { const n = Number(String(x.id).slice(1)); if (Number.isInteger(n)) top = Math.max(top, n); }
  h.seq = Math.max(h.seq ?? 1, top + 1);
  return h;
}

export function fmtNum(v) { return Number.isInteger(v) ? String(v) : String(+v.toFixed(2)); }
