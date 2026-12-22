import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
// Ported from the Tilth prototype's tests: the same rules now live in real-world-terminal/garden.js.
import * as C from "../real-world-terminal/garden.js";
import * as D from "../real-world-terminal/days.js";
import * as U from "../real-world-terminal/units.js";
import { sampleGarden, blankGarden } from "../real-world-terminal/garden-sample.js";
import * as RWT from "../real-world-terminal/core.js";

const PACKET = { name: "Bean", variety: "", family: "Pea", motif: "bean", spacing: 10, method: "direct", indoorDays: 0, days: 60, countFrom: "sow", harvestDays: 20, tender: false, seeds: null, perSpot: 1, notes: "", typical: false };
function mini(packet = {}) {
  const g = C.emptyGarden(2026);
  const bed = C.addBed(g, { name: "Bed", w: 100, h: 60 }), p = C.addPacket(g, { ...PACKET, ...packet });
  const planting = C.addPlanting(g, p.id, "2026-05-01");
  const put = (x, y, pl = planting.id, b = bed.id) => C.placePlant(g, { planting: pl, bed: b, x, y });
  return { g, bed: bed.id, packet: p.id, planting: planting.id, put };
}

// ---- units ----
test("unit conversion is exact for inches, feet and metres, and round trips", () => {
  assert.equal(U.toCm(1, "ft"), 30.48); assert.equal(U.toCm(12, "in"), 30.48); assert.equal(U.toCm(1.2, "m"), 120);
  assert.equal(U.fromCm(243.84, "ft"), 8);
  for (const unit of ["in", "ft", "cm", "m"]) for (const v of [0.5, 1, 3.25, 17, 96]) assert.ok(Math.abs(U.fromCm(U.toCm(v, unit), unit) - v) < 1e-3);
  assert.equal(U.fmtPos(76.2, "ft"), "2 ft 6 in"); assert.equal(U.fmtPos(30.48, "ft"), "1 ft"); assert.equal(U.fmtPos(76.2, "m"), "76.2 cm");
  assert.equal(U.fmtBig(243.84, "ft"), "8 ft"); assert.equal(U.fmtBig(243.84, "m"), "2.44 m");
  assert.throws(() => U.toCm(1, "yard"));
});

// ---- dates ----
test("date arithmetic crosses leap days and year ends", () => {
  assert.equal(D.addDays("2028-02-28", 1), "2028-02-29"); assert.equal(D.addDays("2026-02-28", 1), "2026-03-01");
  assert.equal(D.addDays("2100-02-28", 1), "2100-03-01"); assert.equal(D.addDays("2000-02-28", 1), "2000-02-29");
  assert.equal(D.addDays("2026-12-31", 1), "2027-01-01"); assert.equal(D.addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(D.daysBetween("2027-12-31", "2028-12-31"), 366); assert.equal(D.daysBetween("2026-11-20", "2027-02-18"), 90);
  assert.equal(D.addYears("2028-02-29", 1), "2029-02-28"); assert.equal(D.addYears("2024-02-29", 4), "2028-02-29");
  assert.equal(D.toDay("1970-01-01"), 0);
  for (const bad of ["2026-02-29", "2026-13-01", "2026-00-10", "2026-4-1", "", null, "2026-04-31"]) assert.equal(D.isISO(bad), false);
});
test("every day from 1999 to 2105 round trips and agrees with UTC", () => {
  for (let n = D.toDay("1999-01-01"), end = D.toDay("2105-01-01"); n <= end; n++) {
    const iso = D.fromDay(n);
    assert.equal(D.toDay(iso), n);
    assert.equal(iso, new Date(n * 86400000).toISOString().slice(0, 10));
  }
});
test("no time-zone drift: the same sums in zones either side of the date line", () => {
  const script = `import { todayISO, addDays, daysBetween } from "./real-world-terminal/days.js";
    console.log([todayISO(new Date(2026, 2, 8, 0, 5)), todayISO(new Date(2026, 10, 1, 23, 55)), addDays("2026-03-07", 2), daysBetween("2026-03-01", "2026-11-30")].join());`;
  const run = (TZ) => execFileSync(process.execPath, ["--input-type=module", "-e", script], { cwd: new URL("..", import.meta.url), env: { ...process.env, TZ } }).toString().trim();
  for (const tz of ["Pacific/Kiritimati", "Pacific/Pago_Pago", "America/New_York", "UTC"]) assert.equal(run(tz), "2026-03-08,2026-11-01,2026-03-09,274", tz);
});

// ---- spacing ----
test("spacing: exactly at the needed distance is fine, closer is crowded, both plants are flagged", () => {
  const { g, put } = mini();
  const a = put(20, 30), b = put(30, 30);
  assert.equal(C.crowding(g).size, 0);
  C.movePlant(g, b.id, { x: 29, y: 30 });
  const r = C.crowding(g);
  assert.deepEqual([...r.keys()].sort(), [a.id, b.id].sort());
  assert.equal(r.get(a.id).near[0].need, 10); assert.equal(r.get(a.id).near[0].distance, 9); assert.equal(r.get(a.id).edge, 0);
});
test("spacing between different crops is half of each", () => {
  const { g, bed, put } = mini();
  const big = C.addPlanting(g, C.addPacket(g, { ...PACKET, name: "Squash", spacing: 30 }).id, "2026-05-01").id;
  put(15, 30, big); const bean = put(35, 30);
  assert.equal(C.crowding(g).size, 0);
  assert.equal(C.tryAt(g, big, bed, 54, 30).near.length, 1);
  assert.equal(C.tryAt(g, big, bed, 55, 30).near.length, 0);
  assert.equal(C.tryAt(g, big, bed, 45, 30, bean.id).near.length, 0);   // a plant being moved ignores itself
  assert.equal(C.tryAt(g, { packet: C.currentSeason(g).plantings[1].packet, sow: "2026-05-01" }, bed, 54, 30).near.length, 1);
  assert.equal(C.tryAt(g, { packet: C.currentSeason(g).plantings[1].packet, sow: "2026-09-01" }, bed, 54, 30).near.length, 0);
});
test("bed edges: half the spacing is allowed, less is flagged on every side, outside is refused", () => {
  const { g, put } = mini();
  for (const [x, y] of [[5, 5], [95, 55], [5, 55], [95, 5]]) put(x, y);
  assert.equal(C.crowding(g).size, 0);
  for (const [x, y] of [[4, 30], [96, 30], [50, 4], [50, 56]]) { const p = put(x, y); assert.equal(C.crowding(g).get(p.id).edge, 1); }
  assert.throws(() => put(101, 30), /outside Bed/); assert.throws(() => put(50, -1), /outside/); assert.throws(() => put(NaN, 1));
});
test("plants never in the ground together don't crowd; the day they share does", () => {
  const { g, packet, put } = mini();   // first sowing is out from May 1 to May 1 + 80 = July 20
  put(50, 30);
  const next = C.addPlanting(g, packet, "2026-07-21"); put(50, 30, next.id);
  assert.equal(C.crowding(g).size, 0);
  C.updatePlanting(g, next.id, { sow: "2026-07-20" });
  assert.equal(C.crowding(g).size, 2);
});
test("plants in different beds never crowd each other", () => {
  const { g, planting, put } = mini(), other = C.addBed(g, { name: "B2", w: 100, h: 60 });
  put(50, 30); put(50, 30, planting, other.id);
  assert.equal(C.crowding(g).size, 0);
});
test("a dragged row uses the plant's own spacing", () => {
  const { g, bed, planting } = mini();
  const r = C.placeRow(g, { planting, bed, a: { x: 5, y: 30 }, b: { x: 48, y: 30 } });
  assert.deepEqual(C.currentSeason(g).plants.map((p) => p.x), [5, 15, 25, 35, 45]);
  assert.equal(r.skipped, 0); assert.equal(C.crowding(g).size, 0);
  assert.equal(C.rowPositions({ x: 5, y: 5 }, { x: 5, y: 5 }, 10).length, 1);
});
test("a bed can't shrink past its plants, and removing it takes its plants", () => {
  const { g, bed, put } = mini(); put(90, 30);
  assert.throws(() => C.updateBed(g, bed, { w: 80 }), /1 plant would end up outside/);
  assert.equal(C.updateBed(g, bed, { w: 95 }).w, 95);
  assert.throws(() => C.updateBed(g, bed, { w: "abc" }));
  C.removeBed(g, bed); assert.equal(C.currentSeason(g).plants.length, 0);
});

// ---- windows and frost ----
test("harvest window: from sowing, or from planting out, with an actual planting-out date winning", () => {
  const p = { ...PACKET, method: "indoors", indoorDays: 42, days: 65, countFrom: "transplant", harvestDays: 10 };
  assert.deepEqual(C.plantingWindow({ sow: "2026-03-27", transplant: null }, p), { sow: "2026-03-27", transplant: "2026-05-08", outside: "2026-05-08", from: "2026-05-08", harvestStart: "2026-07-12", harvestEnd: "2026-07-22" });
  assert.equal(C.plantingWindow({ sow: "2026-03-27", transplant: "2026-05-10" }, p).harvestStart, "2026-07-14");
  assert.equal(C.plantingWindow({ sow: "2026-03-27", transplant: null }, { ...p, countFrom: "sow" }).harvestStart, "2026-05-31");
  assert.equal(C.plantingWindow({ sow: "2026-11-15", transplant: null }, { ...PACKET }).harvestStart, "2027-01-14");
});
test("frost fit: day before fits, the frost day itself doesn't, and the sums are shown", () => {
  const season = { lastFrost: "2026-05-01", firstFrost: "2026-10-10" }, p = { ...PACKET, harvestDays: 0 };
  const at = (harvest, packet = p) => C.frostFit({ sow: D.addDays(harvest, -60), transplant: null }, packet, season);
  assert.equal(at("2026-10-09").status, "fits"); assert.equal(at("2026-10-09").spare, 1);
  assert.equal(at("2026-10-10").status, "late"); assert.equal(at("2026-10-11").spare, -1);
  const part = at("2026-10-01", { ...p, harvestDays: 20 });   // picking Oct 1 to Oct 21
  assert.equal(part.status, "partial"); assert.equal(part.over, 12);
  assert.match(part.lines.join("\n"), /Aug 2 \+ 60 days to maturity = first harvest about Oct 1, 2026/);
  assert.match(part.lines.join("\n"), /= 9 days to spare/);
  assert.equal(C.frostFit({ sow: "2026-05-01", transplant: null }, p, { lastFrost: null, firstFrost: null }).status, "unknown");
});
test("a frost-tender crop outside before the last frost is called out; a hardy one isn't", () => {
  const season = { lastFrost: "2026-05-01", firstFrost: "2026-10-10" }, pl = { sow: "2026-04-20", transplant: null };
  assert.equal(C.frostFit(pl, { ...PACKET, tender: true }, season).early, 11);
  assert.equal(C.frostFit(pl, PACKET, season).early, 0);
  assert.equal(C.frostFit({ sow: "2026-05-01", transplant: null }, { ...PACKET, tender: true }, season).early, 0);
});
test("frost dates can span a year end but not run backwards", () => {
  const { g } = mini();
  C.setFrost(g, { lastFrost: "2026-09-20", firstFrost: "2027-05-05" });
  assert.throws(() => C.setFrost(g, { lastFrost: "2026-10-10", firstFrost: "2026-05-01" }), /must come after/);
  assert.equal(C.calendarMonths(g, C.currentSeason(g))[0], "2026-05-01");
  assert.equal(C.calendarMonths(g, C.currentSeason(g)).at(-1), "2027-05-01");
});

// ---- succession ----
test("succession dates include the end date, cross a leap day, and are bounded", () => {
  assert.deepEqual(C.successionDates("2026-04-05", 14, "2026-05-03"), ["2026-04-19", "2026-05-03"]);
  assert.deepEqual(C.successionDates("2026-04-05", 14, "2026-05-02"), ["2026-04-19"]);
  assert.deepEqual(C.successionDates("2028-02-22", 7, "2028-03-07"), ["2028-02-29", "2028-03-07"]);
  assert.deepEqual(C.successionDates("2026-12-25", 7, "2027-01-08"), ["2027-01-01", "2027-01-08"]);
  assert.deepEqual(C.successionDates("2026-04-05", 14, "2026-04-01"), []);
  for (const bad of [0, -3, 1.5, "", NaN]) assert.throws(() => C.successionDates("2026-04-05", bad, "2026-05-03"));
  assert.throws(() => C.successionDates("2026-01-01", 1, "2026-12-31"), /more than 60/);
  const { g, planting } = mini({ method: "indoors", indoorDays: 30 });
  C.updatePlanting(g, planting, { transplant: "2026-06-05" });
  assert.deepEqual(C.addSuccession(g, planting, 10, "2026-05-21").map((p) => p.transplant), ["2026-06-15", "2026-06-25"]);
});

// ---- seeds ----
test("seed count: never below zero, placing stops when seeds run out, removing gives them back", () => {
  const { g, bed, packet, planting, put } = mini({ seeds: 7, perSpot: 3 });
  put(5, 5); const b = put(25, 5);
  assert.deepEqual(C.seedsLeft(g, packet), { counted: true, left: 1, short: 0 });
  assert.throws(() => put(45, 5), /Not enough Bean seeds/);
  C.updatePacket(g, packet, { seeds: 2 });
  assert.deepEqual(C.seedsLeft(g, packet), { counted: true, left: 0, short: 4 });
  C.updatePacket(g, packet, { seeds: 7 }); C.removePlant(g, b.id);
  assert.equal(C.seedsLeft(g, packet).left, 4);
  const r = C.placeRow(g, { planting, bed, a: { x: 5, y: 30 }, b: { x: 45, y: 30 } });
  assert.equal(r.placed.length, 1); assert.equal(r.skipped, 4);
  C.updatePacket(g, packet, { seeds: "" }); assert.equal(C.seedsLeft(g, packet).counted, false); put(45, 5);
  assert.throws(() => C.updatePacket(g, packet, { seeds: -1 }));
});

// ---- seasons and rotation ----
test("a new season copies beds, moves frost dates a year, and uses up planned seeds once", () => {
  const { g, bed, packet, put } = mini({ seeds: 10 }); put(50, 30); put(70, 30);
  C.setFrost(g, { lastFrost: "2028-02-29", firstFrost: "2028-10-10" }); C.currentSeason(g).year = 2028;
  const s = C.newSeason(g, 2029);
  assert.equal(s.beds[0].id, bed); assert.equal(s.plants.length, 0); assert.equal(s.lastFrost, "2029-02-28");
  assert.equal(C.packetOf(g, packet).seeds, 8); assert.equal(C.seedsLeft(g, packet).left, 8);
  s.beds[0].w = 50; assert.equal(g.seasons[0].beds[0].w, 100);
  assert.throws(() => C.newSeason(g, 2029), /already/);
  C.removeSeason(g, s.id);
  assert.equal(C.packetOf(g, packet).seeds, 10); assert.equal(C.seedsLeft(g, packet).left, 8);
  assert.throws(() => C.removeSeason(g, g.season), /at least one/);
});
test("rotation warns for the same family in the same place in the previous saved season only", () => {
  const { g, bed, packet, planting, put } = mini(); put(50, 30);
  const cousin = C.addPacket(g, { ...PACKET, name: "Pea", family: " PEA " }).id, other = C.addPacket(g, { ...PACKET, name: "Beet", family: "Amaranth" }).id, none = C.addPacket(g, { ...PACKET, name: "Mystery", family: "" }).id;
  C.newSeason(g, 2028);   // a gap year: 2026 is still the previous saved season
  const bed2 = C.addBed(g, { name: "B2", w: 100, h: 60 }).id;
  const pl = (k) => C.addPlanting(g, k, "2028-05-01").id, pea = pl(cousin);
  const same = put(55, 30, pea); assert.deepEqual(C.rotation(g).get(same.id), { family: "PEA", crop: "Bean", year: 2026 });
  const clear = put(60, 30, pea), elsewhere = put(50, 30, pea, bed2), beet = put(50, 30, pl(other)), unknown = put(50, 34, pl(none));
  for (const p of [clear, elsewhere, beet, unknown]) assert.equal(C.rotation(g).has(p.id), false);
  C.newSeason(g, 2029); put(50, 30, C.addPlanting(g, packet, "2029-05-01").id);
  assert.equal([...C.rotation(g).values()][0].year, 2028);
  g.season = g.seasons[0].id; assert.equal(C.rotation(g).size, 0);
  assert.ok(planting && bed);
});

// ---- journal ----
test("harvest totals keep units, years and crops apart and don't drift", () => {
  const { g, packet } = mini(), twin = C.addPacket(g, { ...PACKET, name: "bean", variety: "Blue" }).id;
  const pick = (date, amount, unit, k = packet) => C.addEntry(g, { date, type: "harvested", packet: k, amount, unit });
  pick("2026-07-01", 0.1, "lb"); pick("2026-07-02", "0.2", "lb", twin); pick("2026-07-03", 5, "each"); pick("2026-07-04", 1, "kg"); pick("2027-01-01", 2, "lb"); pick("2026-12-31", "", "lb");
  C.addEntry(g, { date: "2026-07-01", type: "watered", amount: 99, unit: "lb" });
  assert.deepEqual(C.harvestTotals(g).map((r) => [r.year, r.unit, r.amount, r.entries]), [[2027, "lb", 2, 1], [2026, "each", 5, 1], [2026, "kg", 1, 1], [2026, "lb", 0.3, 2], [2026, null, 0, 1]]);
  assert.throws(() => pick("2026-07-01", -1, "lb")); assert.throws(() => pick("2026-07-01", 1, "stone")); assert.throws(() => C.addEntry(g, { date: "2026-07-01", type: "harvested", amount: 1, unit: "lb" }), /which crop/);
});
test("journal filter by type, bed, crop, year and words; bed names outlive the bed", () => {
  const { g, bed, packet } = mini();
  C.addEntry(g, { date: "2026-05-01", type: "sowed", bed, packet, note: "Damp soil" }); C.addEntry(g, { date: "2027-05-01", type: "watered", bed, note: "" });
  assert.equal(C.filterJournal(g, { type: "sowed" }).length, 1); assert.equal(C.filterJournal(g, { year: 2027 })[0].type, "watered");
  assert.equal(C.filterJournal(g, { text: "damp" }).length, 1); assert.equal(C.filterJournal(g, { packet }).length, 1);
  assert.equal(C.filterJournal(g, {})[0].date, "2027-05-01");
  C.removeBed(g, bed); assert.equal(C.entryBedName(g, g.journal[0]), "Bed"); assert.equal(C.filterJournal(g, { bed }).length, 2);
});
test("CSV escaping: commas, quotes, line breaks and formula text", () => {
  assert.equal(C.csvCell('say "hi", ok'), '"say ""hi"", ok"'); assert.equal(C.csvCell("a\nb"), '"a\nb"');
  assert.equal(C.csvCell("=SUM(A1)"), "'=SUM(A1)"); assert.equal(C.csvCell("@x"), "'@x"); assert.equal(C.csvCell('-1,"2'), `"'-1,""2"`);
  assert.equal(C.csvCell(1.5), "1.5"); assert.equal(C.csvCell(null), ""); assert.equal(C.csvCell(" pad"), '" pad"');
  const { g, bed, packet } = mini({ name: "Bean, bush" });
  C.addEntry(g, { date: "2026-07-01", type: "harvested", bed, packet, amount: 1.5, unit: "lb", note: 'first "good"\nday' });
  assert.equal(C.journalCSV(g), 'Date,What,Bed,Crop,Variety,Amount,Unit,Note\r\n2026-07-01,harvested,Bed,"Bean, bush",,1.5,lb,"first ""good""\nday"\r\n');
});

// ---- undo ----
test("undo and redo restore the whole garden, and a failed edit changes nothing", () => {
  const { g, bed, planting } = mini(), h = C.createHistory(g, 3), at = (x) => (d) => C.placePlant(d, { planting, bed, x, y: 30 });
  h.apply("one", at(10)); const one = JSON.stringify(h.state); h.apply("two", at(30));
  assert.throws(() => h.apply("bad", at(500))); assert.equal(h.undoLabel, "two");
  assert.equal(h.undo(), "two"); assert.equal(JSON.stringify(h.state), one);
  assert.equal(h.redo(), "two"); assert.equal(C.currentSeason(h.state).plants.length, 2);
  h.undo(); h.apply("three", at(50)); assert.equal(h.redo(), null);
  h.apply("nothing", () => {}); assert.equal(h.undoLabel, "three");
  for (const x of [60, 70, 80]) h.apply(String(x), at(x));
  let n = 0; while (h.undo()) n++; assert.equal(n, 3);
  assert.equal(C.currentSeason(g).plants.length, 0);
});

// ---- saving ----
test("inside a desk backup: the garden round trips exactly", () => {
  const g = sampleGarden("2026-12-16"), desk = { ...RWT.emptyState("2026-12-16"), garden: g };
  const back = RWT.normalize(JSON.parse(JSON.stringify(desk)), "2026-12-16");
  assert.deepEqual(back.garden, g); assert.deepEqual(back.damaged, {});
});
test("corrupted gardens are refused with a reason, and set aside in a desk backup", () => {
  const good = sampleGarden("2026-12-16"), check = (edit) => { const g = structuredClone(good); edit(g); return C.validateGarden(g); };
  const season = (g) => C.currentSeason(g);
  for (const v of [null, [], 5, "x", {}]) assert.notEqual(C.validateGarden(v), null);
  const breaks = {
    "plant outside": (g) => { season(g).plants[0].x = 1e6; }, "plant text x": (g) => { season(g).plants[0].x = "5"; }, "orphan plant": (g) => { season(g).plants[0].planting = "p999"; },
    "bad sow": (g) => { season(g).plantings[0].sow = "2026-02-30"; }, "unknown packet": (g) => { season(g).plantings[0].packet = "k999"; }, "negative seeds": (g) => { g.packets[0].seeds = -4; },
    "zero spacing": (g) => { g.packets[0].spacing = 0; }, "dup id": (g) => { g.packets[1].id = g.packets[0].id; }, "no season": (g) => { g.season = "s999"; }, "frost": (g) => { season(g).firstFrost = "soon"; },
    "journal amount": (g) => { g.journal[1].amount = "lots"; }, "journal null": (g) => { g.journal[0] = null; }, "low seq": (g) => { g.seq = 3; }, "motif": (g) => { g.packets[0].motif = "<script>"; }, "beds": (g) => { season(g).beds = {}; },
  };
  for (const [name, edit] of Object.entries(breaks)) assert.notEqual(check(edit), null, name);
  const desk = { ...RWT.emptyState("2026-12-16"), garden: structuredClone(good) }; desk.garden.seq = 3;
  const n = RWT.normalize(JSON.parse(JSON.stringify(desk)), "2026-12-16");
  assert.ok(n.damaged.garden.problem); assert.equal(n.garden.packets.length, 12); assert.equal(n.garden.journal.length, 0);
});

// ---- sample ----
test("the example garden is valid on any day and shows each kind of warning", () => {
  for (const today of ["2026-12-16", "2028-02-29", "2027-01-01"]) {
    const g = sampleGarden(today), s = C.currentSeason(g);
    assert.equal(C.validateGarden(g), null); assert.equal(C.validateGarden(blankGarden(today)), null);
    assert.ok(g.example && s.exampleDates); assert.ok(g.journal.every((e) => e.date <= today)); assert.ok(C.harvestTotals(g).length);
    assert.equal(C.crowding(g).size, 2); assert.equal(C.rotation(g).size, 1);
    assert.equal(s.plantings.filter((p) => C.frostFit(p, C.packetOf(g, p.packet), s).status === "late").length, 1);
    assert.ok(g.packets.length === 12 && g.packets.every((p) => p.typical && C.seedsLeft(g, p.id).left >= 0));
  }
});
test("a packet in use can't be removed; an unused one can", () => {
  const { g, packet } = mini(), spare = C.addPacket(g, PACKET).id;
  assert.throws(() => C.removePacket(g, packet), /used in 2026/); C.removePacket(g, spare); assert.equal(g.packets.length, 1);
});
