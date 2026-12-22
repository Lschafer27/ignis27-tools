// Real World Terminal · Home: what you own (with warranties and manuals), the upkeep that comes round again, a log of
// DIY jobs and their costs, and preparedness kits with quantities and use-by dates. Money is whole cents. No DOM.
// Nothing here gives safety or repair advice: every interval, quantity and date is one you typed. MIT licence.
import * as D from "./days.js";
import { parseCents } from "./money.js";

const uid = (p) => p + "-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
const stamp = () => new Date().toISOString();
const text = (v, max = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const long = (v, max = 2000) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
const fail = (m) => { throw new Error(m); };
const optDate = (v, what) => { if (v == null || v === "") return ""; if (!D.isISO(v)) fail(`${what} must be a real date.`); return v; };
const optCents = (v, what) => {
  if (v == null || v === "") return null;
  const c = typeof v === "number" ? v : parseCents(v);
  if (c == null || c < 0) fail(`${what} must be an amount, like 249.99, or left empty.`);
  return c;
};
export const SOON_DAYS = 60;
export const UNITS = ["day", "week", "month"];
export const ROOMS = ["Kitchen", "Living room", "Bedroom", "Bathroom", "Hall", "Garage", "Garden", "Utility", "Office", "Loft", "Whole house"];
export const emptyHome = () => ({ assets: [], upkeep: [], jobs: [], kits: [] });

// ---------- things you own ----------
function assetFields(v) {
  const a = { name: text(v.name, 60) || fail("Name the thing (for example Washing machine)."), room: text(v.room, 40), make: text(v.make, 60), serial: text(v.serial, 60),
    bought: optDate(v.bought, "The date bought"), price: optCents(v.price, "The price"), warrantyEnd: optDate(v.warrantyEnd, "The warranty end"), manual: long(v.manual, 300), notes: long(v.notes) };
  if (a.bought && a.warrantyEnd && a.warrantyEnd < a.bought) fail("The warranty ends before the day it was bought.");
  return a;
}
export function addAsset(h, v) { const a = { id: uid("asset"), ...assetFields(v), modified: stamp() }; h.assets.push(a); return a; }
export function updateAsset(h, id, v) { const a = h.assets.find((x) => x.id === id) || fail("That item is gone."); return Object.assign(a, assetFields({ ...a, ...v }), { modified: stamp() }); }
export function removeAsset(h, id) { h.assets = h.assets.filter((a) => a.id !== id); for (const u of h.upkeep) if (u.asset === id) u.asset = ""; }
/** { state: none | ok | soon | expired, days } - days until the warranty ends (negative once it has). */
export function warrantyState(a, today, soon = SOON_DAYS) {
  if (!a.warrantyEnd) return { state: "none", days: null, text: "no warranty date" };
  const days = D.daysBetween(today, a.warrantyEnd);
  if (days < 0) return { state: "expired", days, text: `warranty ended ${D.fmt(a.warrantyEnd, true)}` };
  if (days <= soon) return { state: "soon", days, text: days === 0 ? "warranty ends today" : `warranty ends in ${days} day${days === 1 ? "" : "s"}` };
  return { state: "ok", days, text: `under warranty until ${D.fmt(a.warrantyEnd, true)}` };
}
export const assetsByRoom = (h) => {
  const m = new Map();
  for (const a of [...h.assets].sort((x, y) => x.name.localeCompare(y.name))) { const r = a.room || "No room"; if (!m.has(r)) m.set(r, []); m.get(r).push(a); }
  return [...m].sort((a, b) => a[0].localeCompare(b[0]));
};
export const assetsValue = (h) => h.assets.reduce((s, a) => s + (a.price || 0), 0);

// ---------- upkeep that comes round again ----------
function upkeepFields(v) {
  const n = Number(v.every?.n ?? v.n);
  const unit = v.every?.unit ?? v.unit;
  if (!Number.isInteger(n) || n < 1 || n > 366) fail("\"Every\" must be a whole number from 1 to 366.");
  if (!UNITS.includes(unit)) fail("Choose days, weeks or months.");
  return { task: text(v.task, 80) || fail("Say what the job is (for example Clean the dryer filter)."), every: { n, unit }, asset: v.asset || "", room: text(v.room, 40),
    start: D.isISO(v.start) ? v.start : fail("Pick when it is first due."), notes: long(v.notes, 600) };
}
export function addUpkeep(h, v) { const u = { id: uid("up"), ...upkeepFields(v), history: [], modified: stamp() }; h.upkeep.push(u); return u; }
export function updateUpkeep(h, id, v) { const u = h.upkeep.find((x) => x.id === id) || fail("That job is gone."); return Object.assign(u, upkeepFields({ ...u, ...v }), { modified: stamp() }); }
export function removeUpkeep(h, id) { h.upkeep = h.upkeep.filter((u) => u.id !== id); }
export const lastDone = (u) => (u.history.length ? u.history.reduce((a, b) => (b > a ? b : a)) : "");
/** Due again one interval after the last time it was done; never done = its first due date. */
export const upkeepDue = (u) => { const l = lastDone(u); return l ? D.addInterval(l, u.every) : u.start; };
export function doUpkeep(h, id, on) {
  const u = h.upkeep.find((x) => x.id === id) || fail("That job is gone.");
  if (!D.isISO(on)) fail("Pick a date.");
  if (u.history.includes(on)) fail("It's already marked done that day.");
  u.history.push(on); u.history.sort(); if (u.history.length > 500) u.history.shift(); u.modified = stamp();
  return upkeepDue(u);
}
export function undoUpkeep(h, id, on) {
  const u = h.upkeep.find((x) => x.id === id) || fail("That job is gone.");
  const i = on ? u.history.lastIndexOf(on) : u.history.length - 1;
  if (i < 0) fail("Nothing to undo.");
  u.history.splice(i, 1); u.modified = stamp();
  return upkeepDue(u);
}
export function everyText(e) { const n = e.n, u = e.unit; return n === 1 ? `every ${u}` : `every ${n} ${u}s`; }
/** overdue (before today), today, soon (next 7 days), later. Each { up, due, late }. */
export function upkeepBuckets(h, today) {
  const out = { overdue: [], today: [], soon: [], later: [] }, wk = D.addDays(today, 7);
  for (const up of h.upkeep) {
    const due = upkeepDue(up), item = { up, due, late: Math.max(0, D.daysBetween(due, today)) };
    (due < today ? out.overdue : due === today ? out.today : due <= wk ? out.soon : out.later).push(item);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.due.localeCompare(b.due) || a.up.task.localeCompare(b.up.task));
  return out;
}

// ---------- DIY jobs ----------
function jobFields(v) {
  return { date: D.isISO(v.date) ? v.date : fail("Pick the date of the job."), job: text(v.job, 80) || fail("Say what the job was."), room: text(v.room, 40),
    cost: optCents(v.cost, "The cost"), materials: long(v.materials, 600), hours: v.hours === "" || v.hours == null ? null : (Number.isFinite(+v.hours) && +v.hours >= 0 && +v.hours <= 1000 ? +v.hours : fail("Hours must be a number.")), notes: long(v.notes) };
}
export function addJob(h, v) { const j = { id: uid("job"), ...jobFields(v), modified: stamp() }; h.jobs.push(j); return j; }
export function updateJob(h, id, v) { const j = h.jobs.find((x) => x.id === id) || fail("That job is gone."); return Object.assign(j, jobFields({ ...j, ...v }), { modified: stamp() }); }
export function removeJob(h, id) { h.jobs = h.jobs.filter((j) => j.id !== id); }
export const jobsSorted = (h) => [...h.jobs].sort((a, b) => b.date.localeCompare(a.date));
/** Cost per year, newest first: { year, cents, jobs }. Jobs without a cost count as jobs but add nothing. */
export function jobTotals(h) {
  const m = new Map();
  for (const j of h.jobs) { const y = +j.date.slice(0, 4), r = m.get(y) || { year: y, cents: 0, jobs: 0 }; r.jobs++; r.cents += j.cost || 0; m.set(y, r); }
  return [...m.values()].sort((a, b) => b.year - a.year);
}

// ---------- preparedness kits ----------
export function addKit(h, name) { const k = { id: uid("kit"), name: text(name, 60) || fail("Name the kit (for example Power cut box)."), items: [], modified: stamp() }; h.kits.push(k); return k; }
export function removeKit(h, id) { h.kits = h.kits.filter((k) => k.id !== id); }
function itemFields(v) {
  const q = (x, what) => { if (x === "" || x == null) return 0; const n = Number(x); if (!Number.isFinite(n) || n < 0 || n > 1e6) fail(`${what} must be a number of zero or more.`); return Math.round(n * 100) / 100; };
  return { name: text(v.name, 60) || fail("Name the item."), have: q(v.have, "Have"), want: q(v.want, "Want"), unit: text(v.unit, 16), expires: optDate(v.expires, "The use-by date"), notes: text(v.notes, 160) };
}
export function addKitItem(h, kitId, v) { const k = h.kits.find((x) => x.id === kitId) || fail("That kit is gone."); const i = { id: uid("ki"), ...itemFields(v) }; k.items.push(i); k.modified = stamp(); return i; }
export function updateKitItem(h, kitId, itemId, v) {
  const k = h.kits.find((x) => x.id === kitId) || fail("That kit is gone."), i = k.items.find((x) => x.id === itemId) || fail("That item is gone.");
  Object.assign(i, itemFields({ ...i, ...v })); k.modified = stamp(); return i;
}
export function removeKitItem(h, kitId, itemId) { const k = h.kits.find((x) => x.id === kitId); if (k) { k.items = k.items.filter((i) => i.id !== itemId); k.modified = stamp(); } }
/** Per item: short (how many more you want), and its use-by state none | ok | soon | expired. */
export function itemState(i, today, soon = SOON_DAYS) {
  const short = Math.max(0, Math.round((i.want - i.have) * 100) / 100);
  if (!i.expires) return { short, exp: "none", days: null };
  const days = D.daysBetween(today, i.expires);
  return { short, exp: days < 0 ? "expired" : days <= soon ? "soon" : "ok", days };
}
export function kitSummary(k, today) {
  let short = 0, expired = 0, soon = 0;
  for (const i of k.items) { const s = itemState(i, today); if (s.short > 0) short++; if (s.exp === "expired") expired++; else if (s.exp === "soon") soon++; }
  return { items: k.items.length, short, expired, soon, ready: k.items.length > 0 && !short && !expired };
}
/** Kit items that are short or past/near their date: what to buy. */
export function kitShopping(h, today) {
  const out = [];
  for (const k of h.kits) for (const i of k.items) {
    const s = itemState(i, today);
    if (s.short > 0 || s.exp === "expired") out.push({ kit: k, item: i, qty: s.exp === "expired" ? Math.max(i.want, s.short) : s.short, why: s.exp === "expired" ? "past its date" : "short" });
  }
  return out;
}

/** A made-up home to look around with, dated around `today`. Every name, price and date is an example. */
export function sampleHome(today) {
  const h = emptyHome(), y = (n) => D.addYears(today, n), d = (n) => D.addDays(today, n);
  const wash = addAsset(h, { name: "Washing machine", room: "Utility", make: "Example brand WM-7", serial: "EX-0001", bought: d(-680), price: "429.00", warrantyEnd: d(50), manual: "Paper manual in the kitchen drawer", notes: "Filter is behind the flap at the bottom left." });
  addAsset(h, { name: "Fridge freezer", room: "Kitchen", make: "Example brand FF-2", bought: y(-4), price: "549.99", warrantyEnd: y(-2), manual: "PDF saved in the Home folder on the laptop" });
  const boiler = addAsset(h, { name: "Boiler", room: "Utility", make: "Example combi 24", bought: y(-3), price: "1850.00", warrantyEnd: y(4), notes: "Installer's number is on the sticker on the side." });
  addAsset(h, { name: "Lawn mower", room: "Garage", bought: d(-320), price: "189.00", warrantyEnd: d(410) });
  addAsset(h, { name: "Laptop", room: "Office", make: "Example 14", serial: "EX-4471", bought: d(-200), price: "799.00", warrantyEnd: d(165) });
  const filter = addUpkeep(h, { task: "Clean the washing machine filter", every: { n: 1, unit: "month" }, asset: wash.id, room: "Utility", start: d(-90) });
  doUpkeep(h, filter.id, d(-62)); doUpkeep(h, filter.id, d(-33));
  const smoke = addUpkeep(h, { task: "Test the smoke alarms", every: { n: 1, unit: "month" }, room: "Whole house", start: d(-60) });
  doUpkeep(h, smoke.id, d(-58)); doUpkeep(h, smoke.id, d(-29));
  const service = addUpkeep(h, { task: "Boiler service", every: { n: 12, unit: "month" }, asset: boiler.id, room: "Utility", start: d(-380) });
  doUpkeep(h, service.id, d(-350));
  const gutters = addUpkeep(h, { task: "Clear the gutters", every: { n: 6, unit: "month" }, room: "Garden", start: d(-200) });
  doUpkeep(h, gutters.id, d(-170));
  addUpkeep(h, { task: "Descale the kettle", every: { n: 4, unit: "week" }, room: "Kitchen", start: d(2) });
  addUpkeep(h, { task: "Bleed the radiators", every: { n: 12, unit: "month" }, room: "Whole house", start: d(12) });
  addJob(h, { date: d(-210), job: "Re-sealed the bath", room: "Bathroom", cost: "8.49", materials: "1 tube white sanitary silicone, masking tape", hours: 1.5, notes: "Let it cure 24 hours before using the shower." });
  addJob(h, { date: d(-95), job: "Painted the hall", room: "Hall", cost: "64.20", materials: "2.5 l emulsion, roller, filler", hours: 6 });
  addJob(h, { date: d(-40), job: "Fixed the dripping kitchen tap", room: "Kitchen", cost: "3.99", materials: "Washer kit", hours: 0.5 });
  addJob(h, { date: d(-12), job: "Put up shelves in the office", room: "Office", cost: "41.50", materials: "2 shelves, brackets, wall plugs, 8 screws", hours: 2 });
  const kit = addKit(h, "Power cut box");
  addKitItem(h, kit.id, { name: "Torch", have: 2, want: 2 });
  addKitItem(h, kit.id, { name: "AA batteries", have: 4, want: 12, unit: "", expires: y(5) });
  addKitItem(h, kit.id, { name: "Candles", have: 6, want: 6 });
  addKitItem(h, kit.id, { name: "Bottled water", have: 6, want: 12, unit: "l", expires: d(40) });
  addKitItem(h, kit.id, { name: "Tinned soup", have: 4, want: 4, expires: d(-10) });
  const aid = addKit(h, "First-aid box");
  addKitItem(h, aid.id, { name: "Plasters", have: 30, want: 20 });
  addKitItem(h, aid.id, { name: "Bandages", have: 2, want: 2 });
  addKitItem(h, aid.id, { name: "Antiseptic wipes", have: 10, want: 10, expires: y(1) });
  return h;
}
