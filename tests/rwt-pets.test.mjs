import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
// Ported from the Habitat prototype's tests: the same rules now live in real-world-terminal/pets.js.
import * as D from "../real-world-terminal/days.js";
import * as R from "../real-world-terminal/recur.js";
import * as C from "../real-world-terminal/pets.js";
import { sampleHousehold, NAMES } from "../real-world-terminal/pets-sample.js";
import * as RWT from "../real-world-terminal/core.js";

function onePet() { const h = C.emptyHousehold(); const p = C.addPet(h, { name: "Testy", kind: "fish" }); return { h, p: p.id }; }

// ---------- dates ----------
test("date arithmetic: leap years, month ends, weekdays", () => {
  assert.equal(D.addDays("2028-02-28", 1), "2028-02-29"); assert.equal(D.addDays("2026-02-28", 1), "2026-03-01");
  assert.equal(D.addDays("2026-12-31", 1), "2027-01-01"); assert.equal(D.daysBetween("2026-03-01", "2026-11-30"), 274);
  assert.equal(D.weekday("2026-12-21"), 0); assert.equal(D.weekday("2026-12-27"), 6); assert.equal(D.weekday("1970-01-01"), 3);
  assert.equal(D.mondayOf("2026-12-27"), "2026-12-21");
  assert.equal(D.addMonths("2026-01-31", 1), "2026-02-28"); assert.equal(D.addMonths("2028-01-31", 1), "2028-02-29");
  assert.equal(D.addMonths("2026-02-28", 1, 31), "2026-03-31"); assert.equal(D.addMonths("2026-11-30", 3), "2027-02-28");
  assert.equal(D.addMonths("2026-03-15", -3), "2025-12-15");
  for (let n = D.toDay("1999-01-01"); n <= D.toDay("2031-01-01"); n++) assert.equal(D.fromDay(n), new Date(n * 864e5).toISOString().slice(0, 10));
  for (const bad of ["2026-02-29", "2026-13-01", "2026-04-31", "26-01-01", "", null]) assert.equal(D.isISO(bad), false);
  assert.equal(D.isHHMM("07:30"), true); assert.equal(D.isHHMM("24:00"), false);
});

// ---------- recurrence ----------
/** Independent definition of "does the rule fall on this date", for brute-force checks. */
function falls(rule, start, d) {
  if (d < start || (rule.until && d > rule.until)) return false;
  if (rule.unit === "day") return D.daysBetween(start, d) % rule.n === 0;
  if (rule.unit === "week") {
    const w = D.daysBetween(D.mondayOf(start), D.mondayOf(d)) / 7, days = rule.days?.length ? rule.days : [D.weekday(start)];
    return w % rule.n === 0 && days.includes(D.weekday(d));
  }
  const m = D.monthsBetween(start, d), p = D.parseISO(d), a = D.parseISO(start).d;
  return m % rule.n === 0 && p.d === Math.min(a, D.daysInMonth(p.y, p.m));
}
test("recurrence matches a day-by-day brute force for many rules and starts", () => {
  const starts = ["2026-01-29", "2026-01-31", "2027-12-31", "2028-02-29", "2026-03-08", "2026-10-31", "2026-12-21"];
  const rules = [{ unit: "day", n: 1 }, { unit: "day", n: 3 }, { unit: "day", n: 10 }, { unit: "week", n: 1 }, { unit: "week", n: 2 }, { unit: "week", n: 3, days: [1, 4, 6] },
    { unit: "week", n: 1, days: [0, 6] }, { unit: "month", n: 1 }, { unit: "month", n: 2 }, { unit: "month", n: 12 }, { unit: "day", n: 2, until: "2026-06-01" }, { unit: "month", n: 1, until: "2027-03-31" }];
  for (const start of starts) for (const rule of rules) {
    const end = D.addDays(start, 800), hits = [];
    for (let d = start; d <= end; d = D.addDays(d, 1)) if (falls(rule, start, d)) hits.push(d);
    assert.deepEqual(R.between(rule, start, start, end, 2000), hits, `${JSON.stringify(rule)} from ${start}`);
    for (let k = 0; k < 60; k++) {
      const probe = D.addDays(start, (k * 37) % 760 - 20);
      const want = hits.find((x) => x >= probe) ?? null, before = [...hits].reverse().find((x) => x <= probe) ?? null;
      if (want !== null || rule.until) assert.equal(R.onOrAfter(rule, start, probe), want, `onOrAfter ${probe} ${JSON.stringify(rule)} ${start}`);
      assert.equal(R.onOrBefore(rule, start, probe), before, `onOrBefore ${probe} ${JSON.stringify(rule)} ${start}`);
      assert.equal(R.occursOn(rule, start, probe), hits.includes(probe));
    }
  }
});
test("monthly on the 31st keeps its day after short months; yearly on 29 February uses the 28th", () => {
  const r = { unit: "month", n: 1 };
  assert.deepEqual(R.between(r, "2026-01-31", "2026-01-01", "2026-06-30"), ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31", "2026-06-30"]);
  assert.deepEqual(R.between({ unit: "month", n: 12 }, "2028-02-29", "2028-01-01", "2032-12-31"), ["2028-02-29", "2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  assert.equal(R.after(r, "2026-01-30", "2026-02-28"), "2026-03-30");
  assert.deepEqual(R.between({ unit: "day", n: 7 }, "2026-12-28", "2026-12-28", "2027-01-20"), ["2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18"]);
  assert.equal(R.describe(r, "2026-01-31"), "Every month on the 31st (or the month's last day)");
  assert.equal(R.describe({ unit: "week", n: 2, days: [0, 3] }, "2026-12-21"), "Every 2 weeks on Mon, Thu");
  assert.equal(R.describe(R.once("2027-08-03"), "2027-08-03"), "Once, on Aug 3, 2027");
  assert.equal(R.ruleProblem({ unit: "day", n: 0 }) !== null, true); assert.equal(R.ruleProblem({ unit: "month", n: 1, days: [1] }) !== null, true);
  assert.equal(R.ruleProblem({ unit: "week", n: 1, days: [7] }) !== null, true); assert.equal(R.ruleProblem({ unit: "fortnight", n: 1 }) !== null, true);
});
test("clock changes cannot move a due date: the same answers in zones with and without DST", () => {
  const script = `import * as R from "./real-world-terminal/recur.js"; import * as D from "./real-world-terminal/days.js";
    const out = [R.between({unit:"day",n:1},"2026-03-06","2026-03-06","2026-03-10").join(" "), R.between({unit:"week",n:1},"2026-10-20","2026-10-20","2026-11-10").join(" "),
      R.between({unit:"month",n:1},"2026-01-31","2026-03-01","2026-11-30").join(" "), R.after({unit:"day",n:1},"2026-01-01","2026-03-29"), R.after({unit:"day",n:1},"2026-01-01","2026-10-25"),
      D.todayISO(new Date(2026, 2, 8, 0, 30)), D.todayISO(new Date(2026, 2, 8, 23, 59)), D.todayISO(new Date(2026, 10, 1, 1, 30)), D.todayISO(new Date(2026, 3, 5, 2, 30))];
    console.log(out.join("|"));`;
  const run = (TZ) => execFileSync(process.execPath, ["--input-type=module", "-e", script], { cwd: new URL("..", import.meta.url), env: { ...process.env, TZ } }).toString().trim();
  const want = run("UTC");
  assert.match(want, /^2026-03-06 2026-03-07 2026-03-08 2026-03-09 2026-03-10\|2026-10-20 2026-10-27 2026-11-03 2026-11-10\|2026-03-31 2026-04-30/);
  for (const tz of ["America/New_York", "Europe/London", "Australia/Sydney", "Pacific/Kiritimati", "America/Santiago"]) assert.equal(run(tz), want, tz);
});

// ---------- reminders ----------
test("due buckets: overdue, today, this week (next six days), later", () => {
  const { h, p } = onePet(), t = "2026-12-21";
  const mk = (title, start, rule = { unit: "month", n: 1 }) => C.addReminder(h, p, { title, start, rule });
  mk("late", "2026-12-20"); mk("now", t); mk("in6", "2026-12-27"); mk("in7", "2026-12-28"); mk("ended", "2026-01-01", R.once("2026-01-01"));
  C.completeReminder(h, h.reminders.at(-1).id, "2026-01-02");
  const b = C.dueBuckets(h, t);
  assert.deepEqual(b.overdue.map((x) => [x.rem.title, x.late]), [["late", 1]]);
  assert.deepEqual(b.today.map((x) => x.rem.title), ["now"]);
  assert.deepEqual(b.week.map((x) => x.rem.title), ["in6"]);
  assert.deepEqual(b.later.map((x) => x.rem.title), ["in7"]);
  assert.equal(C.nextDue(h.reminders.at(-1)), null);
});
test("marking done: late clears all missed repeats, early clears one, undo restores", () => {
  const { h, p } = onePet();
  const r = C.addReminder(h, p, { title: "Daily", start: "2026-12-01", rule: { unit: "day", n: 1 } });
  assert.equal(C.nextDue(r), "2026-12-01");
  assert.equal(C.completeReminder(h, r.id, "2026-12-10"), "2026-12-11");   // ten days late: one tick
  assert.equal(C.completeReminder(h, r.id, "2026-12-10"), "2026-12-12");   // early: only the next one
  assert.equal(C.undoComplete(h, r.id), "2026-12-11");
  assert.equal(C.undoComplete(h, r.id), "2026-12-01");
  assert.throws(() => C.undoComplete(h, r.id), /Nothing to undo/);
  const m = C.addReminder(h, p, { title: "Monthly", start: "2026-01-31", rule: { unit: "month", n: 1 } });
  assert.equal(C.completeReminder(h, m.id, "2026-01-31"), "2026-02-28");
  assert.equal(C.completeReminder(h, m.id, "2026-03-02"), "2026-03-31");   // done late in March for February
  const w = C.addReminder(h, p, { title: "Weekly", start: "2026-12-07", rule: { unit: "week", n: 1 } });
  assert.equal(C.completeReminder(h, w.id, "2026-12-23"), "2026-12-28");   // two missed Mondays, both cleared
  const once = C.addReminder(h, null, { title: "Once", start: "2027-01-05", rule: R.once("2027-01-05") });
  assert.equal(C.completeReminder(h, once.id, "2027-01-05"), null);
  assert.throws(() => C.completeReminder(h, once.id, "2027-01-06"), /ended/);
});
test("the month plan shows done ticks and future repeats, never repeats before the next due date", () => {
  const { h, p } = onePet();
  const r = C.addReminder(h, p, { title: "Weekly", start: "2026-12-01", rule: { unit: "week", n: 1 } });
  C.completeReminder(h, r.id, "2026-12-08");
  const plan = C.monthPlan(h, "2026-12-01", "2026-12-21");
  assert.deepEqual(plan.get("2026-12-08").map((x) => x.state), ["done"]);
  assert.equal(plan.has("2026-12-01"), false);
  assert.deepEqual(plan.get("2026-12-15").map((x) => x.state), ["overdue"]);
  assert.deepEqual(plan.get("2026-12-22").map((x) => x.state), ["due"]);
});

// ---------- feeding ----------
test("fed today: schedules by day, tick and untick, history", () => {
  const { h, p } = onePet();
  const f = C.addFeed(h, p, { label: "Pellets", time: "08:00", start: "2026-12-14", rule: { unit: "week", n: 1, days: [0, 1, 2, 3, 4, 5] } });
  assert.equal(C.feedsOn(h, "2026-12-20").length, 0);   // a Sunday
  assert.equal(C.feedsOn(h, "2026-12-21").length, 1);
  C.setFed(h, f.id, "2026-12-21", true, "08:05"); C.setFed(h, f.id, "2026-12-21", true, "08:09");
  assert.equal(h.fed.length, 1); assert.equal(C.feedsOn(h, "2026-12-21")[0].done.time, "08:05");
  C.setFed(h, f.id, "2026-12-21", false); assert.equal(h.fed.length, 0);
  C.setFed(h, f.id, "2026-12-19", true);
  const hist = C.feedHistory(h, f.id, "2026-12-21", 7);
  assert.deepEqual(hist.map((x) => (x.done ? "F" : x.due ? "o" : ".")).join(""), "ooooF.o");
  assert.throws(() => C.addFeed(h, p, { label: "x", start: "2026-12-01", rule: { unit: "day", n: 0 } }), /Repeat/);
  assert.throws(() => C.addFeed(h, p, { label: "x", time: "7:5", start: "2026-12-01", rule: { unit: "day", n: 1 } }), /Time/);
});

// ---------- ranges and stats ----------
test("range checks use the owner's limits, inclusive at both ends", () => {
  const q = { min: 30, max: 33, unit: "°C" };
  assert.equal(C.rangeStatus(30, q).state, "ok"); assert.equal(C.rangeStatus(33, q).state, "ok");
  assert.equal(C.rangeStatus(29.99, q).state, "low"); assert.equal(C.rangeStatus(33.01, q).state, "high");
  assert.equal(C.rangeStatus(0, { min: null, max: 0 }).state, "ok"); assert.equal(C.rangeStatus(0.25, { min: null, max: 0 }).state, "high");
  assert.equal(C.rangeStatus(5, { min: 6.5, max: null }).state, "low");
  assert.equal(C.rangeStatus(5, { min: null, max: null }).state, "none"); assert.equal(C.rangeStatus(null, q).state, "none");
  assert.match(C.rangeStatus(29, q).text, /below your target/);
  assert.equal(C.targetText(q), "30-33 °C"); assert.equal(C.targetText({ min: null, max: 20, unit: "ppm" }), "20 ppm or less");
  const { h, p } = onePet();
  assert.throws(() => C.addParam(h, p, { name: "pH", min: 8, max: 6 }), /above the high/);
  assert.throws(() => C.addParam(h, p, { name: "pH", min: "abc" }), /numbers/);
  const ph = C.addParam(h, p, { name: "pH", min: "6,5", max: "7.5" });
  assert.equal(ph.min, 6.5);
  C.addReading(h, p, { date: "2026-12-01", values: { [ph.id]: "7" } }); C.addReading(h, p, { date: "2026-12-02", values: { [ph.id]: 8 } }); C.addReading(h, p, { date: "2026-12-03", values: { [ph.id]: 6.5 } });
  const s = C.paramStats(h, ph.id);
  assert.equal(s.count, 3); assert.equal(s.outside, 1); assert.equal(s.min, 6.5); assert.equal(s.max, 8);
  assert.equal(C.latestReadings(h, p)[0].value, 6.5);
  assert.throws(() => C.addReading(h, p, { date: "2026-12-04", values: {} }), /at least one/);
  C.removeParam(h, ph.id); assert.equal(h.readings.length, 0);
});
test("weight stats and unit conversion", () => {
  const { h, p } = onePet();
  C.addWeight(h, p, { date: "2026-10-01", value: 4.6, unit: "kg" }); C.addWeight(h, p, { date: "2026-12-10", value: 4.5, unit: "kg" }); C.addWeight(h, p, { date: "2026-11-01", value: 10, unit: "lb" });
  const s = C.weightStats(h, p);
  assert.equal(s.count, 3); assert.equal(s.first.value, 4600); assert.equal(s.last.value, 4500); assert.equal(s.spanDays, 70);
  assert.ok(Math.abs(s.change + 100) < 1e-9); assert.ok(Math.abs(s.perWeek + 10) < 1e-9); assert.equal(s.max, 4600); assert.equal(C.weightsOf(h, p)[1].grams, 4535.924);
  assert.equal(C.fmtWeight(4535.924, "lb"), "10 lb"); assert.equal(C.fmtWeight(62, "g"), "62 g"); assert.equal(C.fmtWeight(4500, "kg"), "4.5 kg");
  assert.throws(() => C.addWeight(h, p, { date: "2026-12-11", value: -1, unit: "g" }), /above zero/);
  assert.deepEqual(C.seriesStats([]), { count: 0 });
  assert.equal(C.seriesStats([{ date: "2026-01-01", value: 5 }]).perWeek, null);
});

// ---------- records, sitter sheet, CSV ----------
test("health records, current medications and removing a pet takes its records with it", () => {
  const { h, p } = onePet();
  C.addHealth(h, p, { kind: "medication", date: "2026-12-01", end: "2026-12-10", title: "Drops", dose: "as labelled" });
  C.addHealth(h, p, { kind: "medication", date: "2026-11-01", title: "Ongoing" });
  assert.deepEqual(C.currentMeds(h, p, "2026-12-10").map((m) => m.title).sort(), ["Drops", "Ongoing"]);
  assert.deepEqual(C.currentMeds(h, p, "2026-12-11").map((m) => m.title), ["Ongoing"]);
  assert.throws(() => C.addHealth(h, p, { kind: "vaccination", date: "2026-12-01", end: "2026-11-01", title: "V" }), /before/);
  C.addFeed(h, p, { label: "F", start: "2026-12-01", rule: { unit: "day", n: 1 } }); C.setFed(h, h.feeds[0].id, "2026-12-01", true);
  C.addReminder(h, p, { title: "R", start: "2026-12-01", rule: { unit: "day", n: 1 } }); C.addReminder(h, null, { title: "Household", start: "2026-12-01", rule: { unit: "day", n: 1 } });
  assert.equal(C.removePet(h, p), 5);
  assert.equal(C.validateHousehold(h), null); assert.equal(h.reminders.length, 1);
});
test("sitter sheet carries the owner's own feeding, targets, meds and the next two weeks", () => {
  const t = "2026-12-21", h = sampleHousehold(t), gecko = h.pets.find((p) => p.name === NAMES.gecko), cat = h.pets.find((p) => p.name === NAMES.cat);
  const s = C.sitterSheet(h, gecko.id, t);
  assert.equal(s.days.length, 14); assert.equal(s.feeds.length, 1);
  assert.deepEqual(s.feeds[0].days.slice(0, 4), [true, false, true, false]);   // every 2 days, due today
  assert.deepEqual(s.targets.map((x) => x.name), ["Warm side", "Cool side", "Humidity"]);
  assert.ok(s.upcoming.every((x) => x.due <= D.addDays(t, 13)));
  assert.deepEqual(C.sitterSheet(h, cat.id, t).meds.map((m) => m.title), ["Example ear drops"]);
  assert.throws(() => C.sitterSheet(h, "nope", t));
});
test("CSV: quoting, formula guard, one log per pet", () => {
  assert.equal(C.csvCell('He said "hi", then left'), '"He said ""hi"", then left"');
  assert.equal(C.csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)"); assert.equal(C.csvCell("-5"), "-5"); assert.equal(C.csvCell("@x"), "'@x");
  assert.equal(C.csvCell(-2.5), "-2.5"); assert.equal(C.csvCell(null), "");
  const t = "2026-12-21", h = sampleHousehold(t), fish = h.pets.find((p) => p.name === NAMES.fish);
  const csv = C.logCSV(h, "readings", fish.id).trim().split("\r\n");
  assert.match(csv[0], /^date,time,pet,Gnocchi: Water temperature \(°C\),Gnocchi: pH,/);
  assert.equal(csv.length, 5);
  assert.ok(csv.some((l) => l.includes("Ammonia high")));
  for (const [k] of C.CSV_LOGS) assert.ok(C.logCSV(h, k).startsWith(C.logCSV(h, k).split("\r\n")[0]));
  assert.throws(() => C.logCSV(h, "nope"));
});

// ---------- the example, validate, migrate, save ----------
test("the example household is valid on any day, including month ends and leap days", () => {
  for (const t of ["2026-12-21", "2026-01-31", "2028-02-29", "2027-03-01", "2026-03-08", "2030-12-31"]) {
    const h = sampleHousehold(t);
    assert.equal(C.validateHousehold(h), null, t);
    assert.equal(h.pets.length, 3);
    const b = C.dueBuckets(h, t);
    assert.ok(b.overdue.length + b.today.length + b.week.length > 0, t);
  }
});
test("validation catches broken links, repeated ids and bad rules", () => {
  const good = sampleHousehold("2026-12-21");
  const broke = (fn) => { const h = structuredClone(good); fn(h); return C.validateHousehold(h); };
  assert.match(broke((h) => { h.feeds[0].pet = "p999"; }), /belongs to no pet/);
  assert.match(broke((h) => { h.weights[1].id = h.weights[0].id; }), /repeated id/);
  assert.match(broke((h) => { h.reminders[0].rule = { unit: "day", n: 1.5 }; }), /whole number/);
  assert.match(broke((h) => { h.readings[0].values.zzz = 1; }), /unknown measurement/);
  assert.match(broke((h) => { h.fed[0].feed = "f999"; }), /no feeding/);
  assert.match(broke((h) => { h.seq = 2; }), /counter/);
  assert.match(broke((h) => { h.pets[0].photo = "javascript:alert(1)"; }), /photo/);
  assert.match(broke((h) => { delete h.weights; }), /weights list/);
  assert.equal(C.validateHousehold(null), "no household in it");
});
test("schema 1 records are upgraded; an unknown repeat is refused", () => {
  const v1 = { seq: 1, units: "kg", owner: { name: "", phone: "", vet: "", vetPhone: "", emergency: "", notes: "" },
    pets: [{ id: "p1", name: "Old", kind: "rabbit" }], weights: [{ id: "w2", pet: "p1", date: "2025-05-01", kg: 1.85 }],
    reminders: [{ id: "q3", pet: "p1", title: "Nails", start: "2025-01-10", every: "monthly", last: "2025-04-10" }, { id: "q4", pet: null, title: "Hay", start: "2025-01-01", every: 10 }] };
  const h = C.migrate(v1, 1);
  assert.equal(C.validateHousehold(h), null);
  assert.equal(h.weights[0].grams, 1850); assert.equal(h.seq, 5);
  assert.deepEqual(h.reminders[0].rule, { unit: "month", n: 1 }); assert.equal(C.nextDue(h.reminders[0]), "2025-05-10");
  assert.deepEqual(h.reminders[1].rule, { unit: "day", n: 10 });
  assert.throws(() => C.migrate({ ...v1, reminders: [{ id: "q3", title: "x", start: "2025-01-01", every: "yearly" }] }, 1), /unknown repeat/);
  assert.throws(() => C.migrate(v1, 3), /no upgrade/);
});
test("inside a desk backup: round trip, and a damaged household is set aside, not dropped", () => {
  const h = sampleHousehold("2026-12-21"), desk = { ...RWT.emptyState("2026-12-21"), pets: h };
  const back = RWT.normalize(JSON.parse(JSON.stringify(desk)), "2026-12-21");
  assert.deepEqual(back.pets, h); assert.deepEqual(back.damaged, {});
  const broken = JSON.parse(JSON.stringify(desk)); broken.pets.feeds[0].pet = "p999";
  const n = RWT.normalize(broken, "2026-12-21");
  assert.equal(n.pets.pets.length, 0); assert.match(n.damaged.pets.problem, /belongs to no pet/); assert.equal(n.damaged.pets.data.pets.length, 3);
});
test("pets: names required, kinds from the list, photo must be a small image data URL", () => {
  const h = C.emptyHousehold();
  assert.throws(() => C.addPet(h, { name: " ", kind: "cat" }), /name/);
  assert.throws(() => C.addPet(h, { name: "A", kind: "dragon" }), /kind/);
  assert.throws(() => C.addPet(h, { name: "A", kind: "cat", photo: "data:image/svg+xml;base64,AAAA" }), /photo/);
  assert.throws(() => C.addPet(h, { name: "A", kind: "cat", photo: "data:image/jpeg;base64," + "A".repeat(C.LIMITS.photoChars) }), /photo/);
  const p = C.addPet(h, { name: "A", kind: "cat", photo: "data:image/jpeg;base64,AAAA", born: "2020-02-29" });
  assert.equal(C.ageText(p.born, "2026-12-21"), "6 yr 9 mo"); assert.equal(C.ageText("2026-12-01", "2026-12-21"), "2 weeks");
});
