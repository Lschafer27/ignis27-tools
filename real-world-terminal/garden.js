// Real World Terminal · Garden (ported from the Tilth prototype): beds, seed packets, sowings, plants, spacing, frost fit,
// rotation, seasons and the journal. No DOM here: app.js draws it, tests/rwt-garden.test.mjs checks it. MIT licence.
//
// garden = { units, example, seq, season, packets[], seasons[], journal[] }
// season = { id, year, lastFrost, firstFrost, exampleDates, rolled, beds[], plantings[], plants[] }
// A bed keeps the same id in every season, so "the same spot" can be compared between years.
// A planting is one sowing of one packet (a date); a plant is one spot in a bed that belongs to a planting.
// Lengths are centimetres. Editing functions change the draft they are given and throw an Error with a plain message.

import { isISO, addDays, daysBetween, addYears, fmt, toDay, parseISO, firstOfMonth, nextMonth, fromDay } from "./days.js";
import { fmtSmall } from "./units.js";

export const APP = "Garden";
export const SCHEMA = 1;
export const LIMITS = { beds: 24, packets: 200, plants: 4000, plantings: 600, journal: 20000, seasons: 40, minBed: 10, maxBed: 3000 };
export const MOTIFS = ["tomato", "pepper", "lettuce", "carrot", "radish", "bean", "pea", "cucumber", "squash", "kale", "onion", "beet", "herb", "flower"];
export const ENTRY_TYPES = ["sowed", "transplanted", "watered", "fed", "weeded", "harvested", "note"];
export const HARVEST_UNITS = ["lb", "oz", "kg", "g", "each", "bunches"];
export const TYPICAL = "typical - check your seed packet";
const EPS = 0.02;   // centimetres; rounding slack so plants exactly at their spacing are never called crowded

// ---------- small helpers ----------
const clean = (s, max = 80) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fail = (m) => { throw new Error(m); };
const num = (v, lo, hi, what) => {
  const n = Number(v);
  if (v === "" || v == null || !Number.isFinite(n) || n < lo || n > hi) fail(`${what} must be a number from ${lo} to ${hi}.`);
  return n;
};
const whole = (v, lo, hi, what) => { const n = num(v, lo, hi, what); if (!Number.isInteger(n)) fail(`${what} must be a whole number.`); return n; };
const round4 = (n) => Math.round(n * 1e4) / 1e4;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
function newId(g, prefix) { g.seq += 1; return `${prefix}${g.seq}`; }

export function emptyGarden(year) {
  return { units: "ft", example: false, seq: 1, season: "s1", packets: [], journal: [],
    seasons: [{ id: "s1", year, lastFrost: null, firstFrost: null, exampleDates: false, rolled: {}, beds: [], plantings: [], plants: [] }] };
}
export function currentSeason(g) { return g.seasons.find((s) => s.id === g.season); }
export function latestSeason(g) { return g.seasons.reduce((a, b) => (b.year > a.year ? b : a)); }
export function previousSeason(g, season = currentSeason(g)) {
  return g.seasons.filter((s) => s.year < season.year).reduce((a, b) => (!a || b.year > a.year ? b : a), null);
}
export function packetOf(g, id) { return g.packets.find((p) => p.id === id); }
export function packetName(p) { return p ? (p.variety ? `${p.name} (${p.variety})` : p.name) : "Unknown crop"; }
const seasonBed = (s, id) => s.beds.find((b) => b.id === id) || fail("That bed is no longer there.");
const seasonPlanting = (s, id) => s.plantings.find((p) => p.id === id) || fail("That sowing is no longer there.");

// ---------- beds ----------
function bedFields(f) {
  const name = clean(f.name, 40) || fail("Give the bed a name.");
  return { name, w: round4(num(f.w, LIMITS.minBed, LIMITS.maxBed, "Bed length in centimetres")), h: round4(num(f.h, LIMITS.minBed, LIMITS.maxBed, "Bed width in centimetres")) };
}
export function addBed(g, f) {
  const s = currentSeason(g);
  if (s.beds.length >= LIMITS.beds) fail(`The Garden holds up to ${LIMITS.beds} beds.`);
  const bed = { id: newId(g, "b"), ...bedFields(f) };
  s.beds.push(bed);
  return bed;
}
export function updateBed(g, id, f) {
  const s = currentSeason(g), bed = seasonBed(s, id), next = bedFields({ ...bed, ...f });
  const outside = s.plants.filter((p) => p.bed === id && (p.x > next.w || p.y > next.h)).length;
  if (outside) fail(`${plural(outside, "plant")} would end up outside the smaller bed. Move or remove ${outside === 1 ? "it" : "them"} first.`);
  return Object.assign(bed, next);
}
export function removeBed(g, id) {
  const s = currentSeason(g);
  seasonBed(s, id);
  s.beds = s.beds.filter((b) => b.id !== id);
  s.plants = s.plants.filter((p) => p.bed !== id);
}

// ---------- packets ----------
export function packetFields(f) {
  const method = ["direct", "indoors", "sets"].includes(f.method) ? f.method : fail("Choose how it is sown.");
  return {
    name: clean(f.name, 40) || fail("Give the crop a name."), variety: clean(f.variety, 40), family: clean(f.family, 40),
    motif: MOTIFS.includes(f.motif) ? f.motif : "herb",
    spacing: round4(num(f.spacing, 1, 500, "Spacing in centimetres")),
    method, indoorDays: method === "indoors" ? whole(f.indoorDays, 0, 365, "Days indoors") : 0,
    days: whole(f.days, 1, 730, "Days to maturity"),
    countFrom: method === "indoors" && f.countFrom === "transplant" ? "transplant" : "sow",
    harvestDays: whole(f.harvestDays, 0, 365, "Days of picking"),
    tender: !!f.tender,
    seeds: f.seeds === "" || f.seeds == null ? null : whole(f.seeds, 0, 1e6, "Seeds in the packet"),
    perSpot: whole(f.perSpot ?? 1, 1, 100, "Seeds per spot"),
    notes: String(f.notes ?? "").trim().slice(0, 1000), typical: !!f.typical,
  };
}
export function addPacket(g, f) {
  if (g.packets.length >= LIMITS.packets) fail(`The Garden holds up to ${LIMITS.packets} seed packets.`);
  const p = { id: newId(g, "k"), ...packetFields(f) };
  g.packets.push(p);
  return p;
}
export function updatePacket(g, id, f) {
  const p = packetOf(g, id) || fail("That packet is gone.");
  return Object.assign(p, packetFields({ ...p, ...f }));
}
export function removePacket(g, id) {
  const used = g.seasons.filter((s) => s.plantings.some((p) => p.packet === id)).map((s) => s.year);
  if (used.length) fail(`This packet is used in ${used.join(", ")}. Remove those sowings first.`);
  if (g.journal.some((e) => e.packet === id)) fail("This packet has journal entries, so it stays to keep them readable.");
  g.packets = g.packets.filter((p) => p.id !== id);
}

// ---------- seeds: counted for the latest season only, and never below zero ----------
export function seedsUsed(g, packetId, season = latestSeason(g)) {
  const p = packetOf(g, packetId), ids = new Set(season.plantings.filter((x) => x.packet === packetId).map((x) => x.id));
  return season.plants.filter((x) => ids.has(x.planting)).length * (p?.perSpot ?? 1);
}
/** { counted, left, short }: left stops at 0; short says how many more the plan needs than the packet holds. */
export function seedsLeft(g, packetId) {
  const p = packetOf(g, packetId);
  if (!p || p.seeds == null) return { counted: false, left: null, short: 0 };
  const diff = p.seeds - seedsUsed(g, packetId);
  return { counted: true, left: Math.max(0, diff), short: Math.max(0, -diff) };
}
function spotsAffordable(g, season, packet) {
  if (season.id !== latestSeason(g).id) return Infinity;
  const s = seedsLeft(g, packet.id);
  return s.counted ? Math.floor(s.left / packet.perSpot) : Infinity;
}

// ---------- plantings ----------
/** A first guess made only from the gardener's own last frost date; with no frost date it is today. */
export function suggestSow(packet, season, today) {
  if (!season.lastFrost) return today;
  return packet.method === "indoors" ? addDays(season.lastFrost, -packet.indoorDays) : season.lastFrost;
}
function plantingDates(sow, transplant) {
  if (!isISO(sow)) fail("Enter a real sowing date.");
  if (transplant && !isISO(transplant)) fail("Enter a real planting-out date.");
  if (transplant && daysBetween(sow, transplant) < 0) fail("The planting-out date must be on or after the sowing date.");
  return { sow, transplant: transplant || null };
}
export function addPlanting(g, packetId, sow, transplant = null) {
  const s = currentSeason(g);
  if (!packetOf(g, packetId)) fail("Choose a seed packet.");
  if (s.plantings.length >= LIMITS.plantings) fail(`The Garden holds up to ${LIMITS.plantings} sowings a season.`);
  const planting = { id: newId(g, "p"), packet: packetId, ...plantingDates(sow, transplant) };
  s.plantings.push(planting);
  return planting;
}
export function updatePlanting(g, id, f) {
  const p = seasonPlanting(currentSeason(g), id), next = { ...p, ...f };
  return Object.assign(p, plantingDates(next.sow, next.transplant));
}
export function removePlanting(g, id) {
  const s = currentSeason(g);
  seasonPlanting(s, id);
  s.plantings = s.plantings.filter((p) => p.id !== id);
  s.plants = s.plants.filter((p) => p.planting !== id);
}
/** Repeat dates after `start`: every `every` days, up to and including `until`. The start itself is not repeated. */
export function successionDates(start, every, until, max = 60) {
  if (!isISO(start) || !isISO(until)) fail("Enter real dates for the repeat.");
  const step = whole(every, 1, 365, "Days between sowings"), out = [];
  for (let d = toDay(start) + step; d <= toDay(until); d += step) {
    if (out.length >= max) fail(`That makes more than ${max} sowings. Use a longer gap or an earlier end date.`);
    out.push(fromDay(d));
  }
  return out;
}
export function addSuccession(g, id, every, until) {
  const base = seasonPlanting(currentSeason(g), id), lead = base.transplant ? daysBetween(base.sow, base.transplant) : null;
  return successionDates(base.sow, every, until).map((sow) => addPlanting(g, base.packet, sow, lead == null ? null : addDays(sow, lead)));
}

// ---------- dates of one planting ----------
export function plantingWindow(planting, packet) {
  const indoors = packet.method === "indoors";
  const outside = indoors ? planting.transplant || addDays(planting.sow, packet.indoorDays) : planting.sow;
  const from = indoors && packet.countFrom === "transplant" ? outside : planting.sow;
  const ready = addDays(from, packet.days);
  return { sow: planting.sow, transplant: indoors ? outside : null, outside, from, harvestStart: ready, harvestEnd: addDays(ready, packet.harvestDays) };
}
/**
 * Does it fit before the gardener's own first frost? "before" means strictly before: a first harvest on the frost date is late.
 * { status: unknown|fits|partial|late, spare, over, early, lines[] } where lines show the sums.
 */
export function frostFit(planting, packet, season) {
  const w = plantingWindow(planting, packet), lines = [];
  const sown = packet.method === "sets" ? "Plant sets" : "Sow", counted = w.transplant && packet.countFrom === "transplant" ? "Plant out" : sown;
  if (w.transplant) lines.push(`${sown} ${fmt(w.sow)} + ${plural(daysBetween(w.sow, w.transplant), "day")} indoors = plant out ${fmt(w.transplant, true)}`);
  lines.push(`${counted} ${fmt(w.from)} + ${plural(packet.days, "day")} to maturity = first harvest about ${fmt(w.harvestStart, true)}`);
  lines.push(`${fmt(w.harvestStart)} + ${plural(packet.harvestDays, "day")} of picking = last harvest about ${fmt(w.harvestEnd, true)}`);
  let early = 0;
  if (packet.tender && season.lastFrost) {
    early = Math.max(0, daysBetween(w.outside, season.lastFrost));
    if (early) lines.push(`Outside from ${fmt(w.outside)}, ${plural(early, "day")} before your last frost (${fmt(season.lastFrost)}): this crop is marked frost tender`);
  }
  if (!season.firstFrost) {
    lines.push("No first frost date entered, so frost fit can't be worked out");
    return { ...w, status: "unknown", spare: null, over: 0, early, lines };
  }
  const spare = daysBetween(w.harvestStart, season.firstFrost), over = Math.max(0, daysBetween(season.firstFrost, w.harvestEnd) + 1);
  let status;
  if (spare <= 0) {
    status = "late";
    lines.push(`First frost ${fmt(season.firstFrost, true)} is ${spare === 0 ? "the same day as" : `${plural(-spare, "day")} before`} the first harvest: does not fit`);
  } else {
    status = over ? "partial" : "fits";
    lines.push(`${fmt(w.harvestStart)} to first frost ${fmt(season.firstFrost, true)} = ${plural(spare, "day")} to spare`);
    if (over) lines.push(`Picking could run into frost: ${plural(over, "day")} of it on or after ${fmt(season.firstFrost)}`);
  }
  if (!packet.tender && status !== "fits") lines.push("You have not marked this crop frost tender, so it may stand some frost; that is yours to judge");
  return { ...w, status, spare, over, early, lines };
}
export const FIT_TEXT = { fits: "Fits before first frost", partial: "Starts in time, picking runs into frost", late: "Too late for first frost", unknown: "Enter your frost dates" };

/** First day of each month the calendar needs, at most 24. */
export function calendarMonths(g, season) {
  const all = [season.lastFrost, season.firstFrost].filter(Boolean);
  for (const p of season.plantings) { const w = plantingWindow(p, packetOf(g, p.packet)); all.push(w.sow, w.outside, w.harvestEnd); }
  if (!all.length) all.push(`${season.year}-01-01`, `${season.year}-12-31`);
  all.sort();
  const months = [], end = all[all.length - 1];
  for (let m = firstOfMonth(all[0]); m <= end && months.length < 24; m = nextMonth(m)) months.push(m);
  return months;
}

// ---------- plants ----------
function spot(bed, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) fail("That isn't a position in the bed.");
  if (x < -EPS || y < -EPS || x > bed.w + EPS || y > bed.h + EPS) fail(`That spot is outside ${bed.name}.`);
  return { x: round4(Math.min(bed.w, Math.max(0, x))), y: round4(Math.min(bed.h, Math.max(0, y))) };
}
export function placePlant(g, { planting, bed, x, y }) {
  const s = currentSeason(g), pl = seasonPlanting(s, planting), b = seasonBed(s, bed), packet = packetOf(g, pl.packet);
  if (s.plants.length >= LIMITS.plants) fail(`The Garden holds up to ${LIMITS.plants} plants a season.`);
  if (spotsAffordable(g, s, packet) < 1) fail(`Not enough ${packetName(packet)} seeds left in the packet. Change its seed count, or clear the count to stop counting.`);
  const at = spot(b, x, y);
  if (s.plants.some((p) => p.planting === planting && p.bed === bed && Math.hypot(p.x - at.x, p.y - at.y) < 0.5)) fail("There is already one from this sowing in that spot.");
  const plant = { id: newId(g, "t"), planting, bed, ...at };
  s.plants.push(plant);
  return plant;
}
/** Evenly spaced positions from a toward b, using the plant's own spacing. */
export function rowPositions(a, b, spacing) {
  const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.floor(len / spacing + 1e-6), out = [{ x: round4(a.x), y: round4(a.y) }];
  for (let i = 1; i <= n; i++) out.push({ x: round4(a.x + ((b.x - a.x) / len) * spacing * i), y: round4(a.y + ((b.y - a.y) / len) * spacing * i) });
  return out;
}
export function placeRow(g, { planting, bed, a, b }) {
  const s = currentSeason(g), packet = packetOf(g, seasonPlanting(s, planting).packet), bd = seasonBed(s, bed);
  const spots = rowPositions(a, b, packet.spacing).filter((p) => p.x >= -EPS && p.y >= -EPS && p.x <= bd.w + EPS && p.y <= bd.h + EPS);
  const placed = []; let problem = null;
  for (const p of spots) { try { placed.push(placePlant(g, { planting, bed, ...p })); } catch (e) { problem = e.message; } }
  if (!placed.length) fail(problem || "Nothing fits along that line.");
  return { placed, skipped: spots.length - placed.length, problem };
}
export function movePlant(g, id, { bed, x, y }) {
  const s = currentSeason(g), p = s.plants.find((q) => q.id === id) || fail("That plant is gone.");
  const b = seasonBed(s, bed ?? p.bed);
  return Object.assign(p, { bed: b.id, ...spot(b, x, y) });
}
export function removePlant(g, id) {
  const s = currentSeason(g);
  if (!s.plants.some((p) => p.id === id)) fail("That plant is gone.");
  s.plants = s.plants.filter((p) => p.id !== id);
}

// ---------- spacing ----------
/** Plants as circles: the distance two need is half of one's spacing plus half of the other's. */
function asCircles(g, season) {
  const info = new Map(season.plantings.map((p) => {
    const packet = packetOf(g, p.packet), w = plantingWindow(p, packet);
    return [p.id, { packet, r: packet.spacing / 2, from: toDay(w.outside), to: toDay(w.harvestEnd) }];
  }));
  return season.plants.map((p) => ({ ...info.get(p.planting), id: p.id, bed: p.bed, x: p.x, y: p.y }));
}
/** Problems a circle has at (x, y): { edge: cm short of half its spacing or 0, gap, near: [{id, packet, distance, need}] }. */
export function checkSpot(circles, bed, c) {
  const gap = Math.min(c.x, c.y, bed.w - c.x, bed.h - c.y), near = [];
  for (const o of circles) {
    if (o.bed !== bed.id || o.id === c.id) continue;
    if (o.to < c.from || c.to < o.from) continue;   // never in the ground at the same time
    const need = o.r + c.r, dx = o.x - c.x, dy = o.y - c.y;
    if (Math.abs(dx) >= need || Math.abs(dy) >= need) continue;
    const distance = Math.hypot(dx, dy);
    if (distance < need - EPS) near.push({ id: o.id, packet: o.packet, distance, need });
  }
  return { edge: gap < c.r - EPS ? round4(c.r - gap) : 0, gap, near };
}
/** Map of plant id -> { edge, gap, near } for every plant with a spacing problem. */
export function crowding(g, season = currentSeason(g)) {
  const circles = asCircles(g, season), byBed = new Map(season.beds.map((b) => [b.id, []])), out = new Map();
  for (const c of circles) byBed.get(c.bed).push(c);
  for (const b of season.beds) for (const c of byBed.get(b.id)) {
    const r = checkSpot(byBed.get(b.id), b, c);
    if (r.edge || r.near.length) out.set(c.id, r);
  }
  return out;
}
/** The same check for a plant that isn't there yet (or is being moved: pass its id as `ignore`). `sowing` is a planting id, or { packet, sow } for one not made yet. */
export function tryAt(g, sowing, bedId, x, y, ignore = null) {
  const s = currentSeason(g), planting = typeof sowing === "string" ? seasonPlanting(s, sowing) : { transplant: null, ...sowing }, packet = packetOf(g, planting.packet), w = plantingWindow(planting, packet);
  return checkSpot(asCircles(g, s), seasonBed(s, bedId), { id: ignore, x, y, r: packet.spacing / 2, from: toDay(w.outside), to: toDay(w.harvestEnd) });
}
export function crowdingText(g, r, packet) {
  const out = r.near.slice(0, 4).map((n) => `${fmtSmall(n.distance, g.units)} from ${packetName(n.packet)}; together they need ${fmtSmall(n.need, g.units)}`);
  if (r.near.length > 4) out.push(`and ${r.near.length - 4} more too close`);
  if (r.edge) out.push(`${fmtSmall(Math.max(0, r.gap), g.units)} from the bed edge; half its spacing is ${fmtSmall(packet.spacing / 2, g.units)}`);
  return out;
}

// ---------- rotation ----------
const familyKey = (f) => clean(f).toLowerCase();
/**
 * Map of plant id -> { family, crop, year } where a plant's circle overlaps a circle of the same family
 * in the same bed in the gardener's own previous saved season. Positions are measured from the bed's top left corner.
 */
export function rotation(g, season = currentSeason(g)) {
  const prev = previousSeason(g, season), out = new Map();
  if (!prev) return out;
  const before = new Map();
  for (const c of asCircles(g, prev)) {
    const fam = familyKey(c.packet.family), k = `${c.bed}|${fam}`;
    if (!fam) continue;
    if (!before.has(k)) before.set(k, []);
    before.get(k).push(c);
  }
  for (const c of asCircles(g, season)) {
    const hit = (before.get(`${c.bed}|${familyKey(c.packet.family)}`) || []).find((o) => Math.hypot(o.x - c.x, o.y - c.y) < o.r + c.r - EPS);
    if (hit) out.set(c.id, { family: c.packet.family, crop: packetName(hit.packet), year: prev.year });
  }
  return out;
}

// ---------- seasons ----------
export function newSeason(g, year) {
  const y = whole(year, 1900, 2198, "Year"), from = currentSeason(g);
  if (g.seasons.some((s) => s.year === y)) fail(`You already have a ${y} season.`);
  if (g.seasons.length >= LIMITS.seasons) fail(`The Garden holds up to ${LIMITS.seasons} seasons.`);
  const last = latestSeason(g), rolled = {};
  if (y > last.year) for (const p of g.packets) if (p.seeds != null) {   // last season's planned seeds leave the packet
    const used = Math.min(p.seeds, seedsUsed(g, p.id, last));
    if (used) { p.seeds -= used; rolled[p.id] = used; }
  }
  const shift = (d) => { if (!d) return null; const n = addYears(d, y - from.year); return isISO(n) ? n : null; };
  const s = { id: newId(g, "s"), year: y, lastFrost: shift(from.lastFrost), firstFrost: shift(from.firstFrost), exampleDates: from.exampleDates, rolled,
    beds: structuredClone(from.beds), plantings: [], plants: [] };
  g.seasons.push(s);
  g.seasons.sort((a, b) => a.year - b.year);
  g.season = s.id;
  return s;
}
export function removeSeason(g, id) {
  if (g.seasons.length < 2) fail("The garden needs at least one season.");
  const s = g.seasons.find((x) => x.id === id) || fail("That season is gone.");
  if (s.id === latestSeason(g).id) for (const [pid, n] of Object.entries(s.rolled)) { const p = packetOf(g, pid); if (p && p.seeds != null) p.seeds += n; }
  g.seasons = g.seasons.filter((x) => x.id !== id);
  if (g.season === id) g.season = latestSeason(g).id;
}
export function setFrost(g, { lastFrost, firstFrost }) {
  for (const d of [lastFrost, firstFrost]) if (d && !isISO(d)) fail("Enter a real date.");
  if (lastFrost && firstFrost && daysBetween(lastFrost, firstFrost) <= 0) fail("The first frost (autumn) must come after the last frost (spring) of the same growing season.");
  Object.assign(currentSeason(g), { lastFrost: lastFrost || null, firstFrost: firstFrost || null, exampleDates: false });
}

// ---------- journal ----------
export function findBed(g, id) {
  for (const s of [...g.seasons].reverse()) { const b = s.beds.find((x) => x.id === id); if (b) return b; }
  return null;
}
export function entryFields(g, f) {
  if (!isISO(f.date)) fail("Enter a real date for the entry.");
  if (!ENTRY_TYPES.includes(f.type)) fail("Choose what you did.");
  const harvested = f.type === "harvested", packet = f.packet || null, bed = f.bed || null;
  if (packet && !packetOf(g, packet)) fail("That crop is no longer there.");
  if (harvested && !packet) fail("Choose which crop you harvested.");
  const given = harvested && f.amount !== "" && f.amount != null, amount = given ? num(f.amount, 0, 1e6, "Amount") : null;
  if (given && !HARVEST_UNITS.includes(f.unit)) fail("Choose a unit for the amount.");
  return { date: f.date, type: f.type, bed, bedName: bed ? findBed(g, bed)?.name ?? clean(f.bedName, 40) : "", packet, plant: f.plant || null,
    amount, unit: given ? f.unit : null, note: String(f.note ?? "").trim().slice(0, 2000) };
}
export function addEntry(g, f) {
  if (g.journal.length >= LIMITS.journal) fail("The journal is full. Export it, then remove old entries.");
  const e = { id: newId(g, "j"), ...entryFields(g, f) };
  g.journal.push(e);
  return e;
}
export function updateEntry(g, id, f) {
  const e = g.journal.find((x) => x.id === id) || fail("That entry is gone.");
  return Object.assign(e, entryFields(g, { ...e, ...f }));
}
export function removeEntry(g, id) { g.journal = g.journal.filter((e) => e.id !== id); }
export function entryBedName(g, e) { return e.bed ? findBed(g, e.bed)?.name ?? e.bedName : ""; }

/** Newest first. f: { type, bed, packet, year, text }, any of them empty. */
export function filterJournal(g, f = {}) {
  const text = clean(f.text).toLowerCase();
  const hay = (e) => { const p = packetOf(g, e.packet); return `${e.note} ${p?.name ?? ""} ${p?.variety ?? ""} ${entryBedName(g, e)} ${e.type}`.toLowerCase(); };
  return g.journal.filter((e) => (!f.type || e.type === f.type) && (!f.bed || e.bed === f.bed) && (!f.packet || e.packet === f.packet)
    && (!f.year || e.date.startsWith(`${f.year}-`)) && (!text || hay(e).includes(text)))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : +b.id.slice(1) - +a.id.slice(1)));
}
/** Totals by year, crop name and unit. Different units are never added together or converted. */
export function harvestTotals(g) {
  const rows = new Map();
  for (const e of g.journal) {
    if (e.type !== "harvested") continue;
    const crop = packetOf(g, e.packet)?.name ?? "Unknown crop", year = parseISO(e.date).y, unit = e.amount == null ? null : e.unit;
    const key = `${year}|${crop.toLowerCase()}|${unit}`, r = rows.get(key) || { year, crop, unit, amount: 0, entries: 0 };
    r.entries += 1;
    r.amount = Math.round((r.amount + (e.amount ?? 0)) * 1e6) / 1e6;
    rows.set(key, r);
  }
  return [...rows.values()].sort((a, b) => b.year - a.year || a.crop.localeCompare(b.crop) || String(a.unit).localeCompare(String(b.unit)));
}
/** One CSV cell: quoted when needed, and text a spreadsheet would run as a formula gets a leading apostrophe. */
export function csvCell(v) {
  if (v == null) return "";
  let s = String(v);
  if (typeof v !== "number" && /^\s*[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}
export function journalCSV(g, entries = filterJournal(g)) {
  const rows = [["Date", "What", "Bed", "Crop", "Variety", "Amount", "Unit", "Note"]];
  for (const e of entries) { const p = packetOf(g, e.packet); rows.push([e.date, e.type, entryBedName(g, e), p?.name, p?.variety, e.amount, e.unit, e.note]); }
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// ---------- saved files ----------
/** null when the data is a whole, usable garden; otherwise what is wrong with it. */
export function validateGarden(g) {
  const obj = (v) => v && typeof v === "object" && !Array.isArray(v);
  const str = (v, max) => typeof v === "string" && v.length <= max;
  const fin = (v, lo, hi) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
  const date = (v) => v === null || isISO(v);
  if (!obj(g)) return "there is no garden in it.";
  if (g.units !== "ft" && g.units !== "m") return "the units are missing.";
  if (typeof g.example !== "boolean" || !Number.isSafeInteger(g.seq) || g.seq < 0) return "its header is incomplete.";
  for (const k of ["packets", "seasons", "journal"]) if (!Array.isArray(g[k]) || g[k].length > LIMITS[k]) return `the ${k} list is missing or too long.`;
  if (!g.seasons.length) return "it has no season.";
  const take = (seen, v, prefix) => {
    const ok = typeof v === "string" && v[0] === prefix && /^.\d{1,12}$/.test(v) && !seen.has(v) && +v.slice(1) <= g.seq;
    if (ok) seen.add(v);
    return ok;
  };
  const packets = new Set(), seasons = new Set(), years = new Set(), entries = new Set();
  for (const p of g.packets) {
    if (!obj(p) || !take(packets, p.id, "k")) return "a seed packet has a missing or repeated id.";
    let same;
    try { same = packetFields(p); } catch (e) { return `a seed packet is not usable. ${e.message}`; }
    for (const k of Object.keys(same)) if (same[k] !== p[k]) return `seed packet ${same.name}: the ${k} value is not usable.`;
  }
  for (const s of g.seasons) {
    if (!obj(s) || !take(seasons, s.id, "s") || !Number.isInteger(s.year) || s.year < 1900 || s.year > 2198 || years.has(s.year)) return "a season has a missing or repeated year.";
    years.add(s.year);
    if (!date(s.lastFrost) || !date(s.firstFrost) || typeof s.exampleDates !== "boolean") return `the ${s.year} frost dates are not real dates.`;
    if (s.lastFrost && s.firstFrost && s.lastFrost >= s.firstFrost) return `the ${s.year} frost dates are out of order.`;
    if (!obj(s.rolled) || Object.values(s.rolled).some((n) => !Number.isInteger(n) || n < 0)) return `the ${s.year} seed counts are not usable.`;
    for (const k of ["beds", "plantings", "plants"]) if (!Array.isArray(s[k]) || s[k].length > LIMITS[k]) return `the ${s.year} ${k} list is missing or too long.`;
    const beds = new Set(), plantings = new Set(), plants = new Set(), size = new Map();
    for (const b of s.beds) {
      if (!obj(b) || !take(beds, b.id, "b") || !str(b.name, 40) || !b.name || !fin(b.w, LIMITS.minBed, LIMITS.maxBed) || !fin(b.h, LIMITS.minBed, LIMITS.maxBed)) return `a bed in ${s.year} is not usable.`;
      size.set(b.id, b);
    }
    for (const p of s.plantings) {
      if (!obj(p) || !take(plantings, p.id, "p") || !packets.has(p.packet) || !isISO(p.sow) || !date(p.transplant) || (p.transplant && p.transplant < p.sow)) return `a sowing in ${s.year} is not usable.`;
    }
    for (const t of s.plants) {
      if (!obj(t) || !take(plants, t.id, "t") || !plantings.has(t.planting) || !beds.has(t.bed) || !fin(t.x, 0, size.get(t.bed).w) || !fin(t.y, 0, size.get(t.bed).h)) return `a plant in ${s.year} is outside its bed or belongs to nothing.`;
    }
  }
  if (!seasons.has(g.season)) return "the open season is missing.";
  for (const e of g.journal) {
    if (!obj(e) || !take(entries, e.id, "j") || !isISO(e.date) || !ENTRY_TYPES.includes(e.type) || !str(e.note, 2000) || !str(e.bedName, 40)) return "a journal entry is not usable.";
    if ((e.packet !== null && !packets.has(e.packet)) || (e.bed !== null && !str(e.bed, 14)) || (e.plant !== null && !str(e.plant, 14))) return "a journal entry points at nothing.";
    if (e.type === "harvested" && !e.packet) return "a harvest has no crop.";
    if (e.amount !== null ? !fin(e.amount, 0, 1e6) || !HARVEST_UNITS.includes(e.unit) : e.unit !== null) return "a harvest amount is not usable.";
  }
  return null;
}

// ---------- undo ----------
/** Whole-garden undo. apply(label, fn) runs fn on a copy; if it throws, nothing changes. */
export function createHistory(initial, limit = 100) {
  let now = JSON.stringify(initial), state = JSON.parse(now);
  const past = [], future = [];
  const go = (text) => { now = text; state = JSON.parse(text); };
  const step = (from, to) => { const s = from.pop(); if (!s) return null; to.push({ label: s.label, text: now }); go(s.text); return s.label; };
  return {
    get state() { return state; },
    get undoLabel() { return past.length ? past[past.length - 1].label : null; },
    get redoLabel() { return future.length ? future[future.length - 1].label : null; },
    apply(label, fn) {
      const draft = JSON.parse(now), result = fn(draft), text = JSON.stringify(draft);
      if (text === now) return result;
      past.push({ label, text: now });
      if (past.length > limit) past.shift();
      future.length = 0;
      go(text);
      return result;
    },
    /** A change that is not worth an undo step, such as which season is open. */
    quiet(fn) { const draft = JSON.parse(now); fn(draft); go(JSON.stringify(draft)); },
    undo() { return step(past, future); },
    redo() { return step(future, past); },
  };
}
