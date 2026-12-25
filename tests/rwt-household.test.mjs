// Real World Terminal: Money, Home, Tasks / Dinner / Links / Writing, the charts, what feeds the calendar, and backups
// across the version 1 -> 2 change.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../real-world-terminal/money.js";
import * as H from "../real-world-terminal/home.js";
import * as X from "../real-world-terminal/house.js";
import * as V from "../real-world-terminal/charts.js";
import * as F from "../real-world-terminal/feeds.js";
import * as D from "../real-world-terminal/days.js";
import * as C from "../real-world-terminal/core.js";

// ---------- money ----------
test("amounts become whole cents, whatever the separators", () => {
  const cases = { "12.34": 1234, "12": 1200, "$12": 1200, "1,234.50": 123450, "1.234,50": 123450, "12,5": 1250, "12,50": 1250, "1,234": 123400, "-3.10": -310, ".5": 50, "€ 9,99": 999, "0.1": 10, "1.234.567": 123456700, "£1 000.00": 100000 };
  for (const [s, c] of Object.entries(cases)) assert.equal(M.parseCents(s), c, s);
  for (const bad of ["", "abc", "1.234", "0.005", "1,23,4", "12.3.4", "--5", "1e3"]) assert.equal(M.parseCents(bad), null, bad);   // "1.234": three decimals is too ambiguous to guess
  assert.equal(M.fmtCents(123456), "$1,234.56"); assert.equal(M.fmtCents(-5), "-$0.05"); assert.equal(M.fmtCents(0, "£"), "£0.00"); assert.equal(M.plainCents(-1205), "-12.05");
});
test("ten payments of 0.10 add up to exactly 1.00 (no floating-point drift)", () => {
  const m = M.emptyMoney();
  for (let i = 0; i < 10; i++) M.addTx(m, { date: "2026-12-01", kind: "expense", amount: "0.10" });
  M.addTx(m, { date: "2026-12-02", kind: "income", amount: "0.30" });
  assert.deepEqual(M.monthTotals(m, "2026-12"), { income: 30, expense: 100, net: -70 });
  assert.ok(m.tx.every((t) => Number.isSafeInteger(t.amount)));
  assert.throws(() => M.addTx(m, { date: "2026-12-01", kind: "expense", amount: "0" }), /more than zero/);
  assert.throws(() => M.addTx(m, { date: "2026-02-30", kind: "expense", amount: "1" }), /real date/);
});
test("monthly series, category totals and budget progress", () => {
  const m = M.emptyMoney(), g = m.cats.find((c) => c.name === "Groceries").id, f = m.cats.find((c) => c.name === "Fun").id;
  M.setBudget(m, g, 200_00);
  M.addTx(m, { date: "2026-11-30", kind: "expense", amount: 50_00, cat: g });
  M.addTx(m, { date: "2026-12-01", kind: "expense", amount: 150_00, cat: g });
  M.addTx(m, { date: "2026-12-31", kind: "expense", amount: 75_01, cat: g });
  M.addTx(m, { date: "2026-12-15", kind: "expense", amount: 20_00, cat: f });
  M.addTx(m, { date: "2026-12-15", kind: "income", amount: 1000_00 });
  assert.deepEqual(M.monthList("2027-02", 4), ["2026-11", "2026-12", "2027-01", "2027-02"]);
  assert.deepEqual(M.monthSeries(m, "2026-12", 2).map((x) => [x.ym, x.expense, x.income]), [["2026-11", 5000, 0], ["2026-12", 24501, 100000]]);
  assert.deepEqual(M.categoryTotals(m, "2026-12").map((x) => [x.name, x.cents]), [["Groceries", 22501], ["Fun", 2000]]);
  const b = M.budgetProgress(m, "2026-12")[0];
  assert.deepEqual([b.spent, b.left, b.pct, b.over], [22501, -2501, 113, true]);
  assert.throws(() => M.setBudget(m, m.cats.find((c) => c.kind === "income").id, 5), /spending/);
});
test("recurring bills: pay logs the spending, moves to the next date, and undo takes both back", () => {
  const m = M.emptyMoney(), b = M.addBill(m, { title: "Rent", amount: "900", start: "2026-01-31", rule: { unit: "month", n: 1 } });
  assert.equal(M.billNext(b), "2026-01-31");
  assert.deepEqual(M.billDates(b, "2026-04-30"), ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  assert.equal(M.payBill(m, b.id, "2026-02-01"), "2026-02-28");
  assert.equal(m.tx.length, 1); assert.equal(m.tx[0].amount, 90000); assert.equal(m.tx[0].bill, b.id);
  assert.deepEqual(M.billsDue(m, "2026-03-01", "2026-03-31").map((x) => x.date), ["2026-02-28", "2026-03-31"]);   // the overdue one first
  assert.equal(M.undoPay(m, b.id), "2026-01-31"); assert.equal(m.tx.length, 0);
  assert.throws(() => M.undoPay(m, b.id), /Nothing to undo/);
  assert.deepEqual(M.billsInMonth(m, "2026-02"), { total: 90000, count: 1 });
});
test("a weekly bill on several weekdays counts every one of them in the month's bill total", () => {
  // Mon, Wed and Fri in January 2027 (the 1st is a Friday): 4 + 4 + 5 = 13 due dates, not one a week.
  const m = M.emptyMoney();
  M.addBill(m, { title: "Dog walker", amount: "10", start: "2026-12-01", rule: { unit: "week", n: 1, days: [0, 2, 4] } });
  assert.deepEqual(M.billsInMonth(m, "2027-01"), { total: 13000, count: 13 });
  M.addBill(m, { title: "Cleaner", amount: "20", start: "2026-12-01", rule: { unit: "week", n: 2, days: [1, 3] } });   // Tue + Thu, every other week
  const cleaner = M.billsInMonth(m, "2027-01").count - 13;
  assert.ok(cleaner >= 4 && cleaner <= 6, `every other week on two days is 4 to 6 dates in a month, got ${cleaner}`);
});
test("savings goals: progress, never below zero, and what a month needs (rounded up)", () => {
  const m = M.emptyMoney(), g = M.addGoal(m, { name: "Trip", target: "1000", by: "2027-06-21" });
  M.addToGoal(m, g.id, 100_01, "2026-12-21");
  const p = M.goalProgress(g, "2026-12-21");
  assert.equal(p.pct, 10); assert.equal(p.left, 89999); assert.equal(p.months, 6); assert.equal(p.perMonth, 15000);   // 899.99 / 6 = 149.998... -> 150.00
  M.addToGoal(m, g.id, -500_00, "2026-12-22"); assert.equal(g.saved, 0);
  assert.throws(() => M.addToGoal(m, g.id, -1, "2026-12-22"), /nothing saved/);
});
test("CSV out and back in: quoted text, formula guard, duplicates skipped, new categories made", () => {
  const m = M.sampleMoney("2026-12-21"), csv = M.txCSV(m);
  assert.match(csv.split("\r\n")[0], /^Date,Type,Category,Amount,Note$/);
  const fresh = M.emptyMoney(), r = M.importCSV(fresh, csv);
  assert.equal(r.added, m.tx.length); assert.deepEqual(r.errors, []);
  assert.equal(M.monthTotals(fresh, "2026-11").expense, M.monthTotals(m, "2026-11").expense);
  assert.equal(M.importCSV(fresh, csv).skipped, m.tx.length);
  const odd = M.emptyMoney(), r2 = M.importCSV(odd, 'date,amount,description,category\n2026-12-01,-12.50,"Lunch, with ""Jo""",Snacks\n2026-12-02,200,Refund,\nbad,1,x,\n2026-12-03,=1+1,y,');
  assert.equal(r2.added, 2); assert.equal(r2.errors.length, 2);
  assert.equal(odd.tx[0].kind, "expense"); assert.equal(odd.tx[0].note, 'Lunch, with "Jo"'); assert.equal(M.catOf(odd, odd.tx[0].cat).name, "Snacks");
  assert.equal(odd.tx[1].kind, "income");
  assert.equal(M.csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)"); assert.equal(M.csvCell("-12.50"), "-12.50");
});

// ---------- home ----------
test("warranties: expired, ending soon, fine, none", () => {
  const t = "2026-12-21";
  assert.equal(H.warrantyState({ warrantyEnd: "2026-12-20" }, t).state, "expired");
  assert.equal(H.warrantyState({ warrantyEnd: t }, t).text, "warranty ends today");
  assert.equal(H.warrantyState({ warrantyEnd: D.addDays(t, 60) }, t).state, "soon");
  assert.equal(H.warrantyState({ warrantyEnd: D.addDays(t, 61) }, t).state, "ok");
  assert.equal(H.warrantyState({ warrantyEnd: "" }, t).state, "none");
  const h = H.emptyHome();
  assert.throws(() => H.addAsset(h, { name: "TV", bought: "2026-01-01", warrantyEnd: "2025-01-01" }), /before/);
  assert.equal(H.addAsset(h, { name: "TV", price: "1,299.00" }).price, 129900);
});
test("upkeep comes round one interval after it was last done; month ends hold", () => {
  const h = H.emptyHome(), u = H.addUpkeep(h, { task: "Filter", every: { n: 1, unit: "month" }, start: "2026-01-31" });
  assert.equal(H.upkeepDue(u), "2026-01-31");
  assert.equal(H.doUpkeep(h, u.id, "2026-01-31"), "2026-02-28");
  assert.equal(H.doUpkeep(h, u.id, "2026-03-05"), "2026-04-05");
  assert.throws(() => H.doUpkeep(h, u.id, "2026-03-05"), /already/);
  assert.equal(H.doUpkeep(h, u.id, "2026-02-10"), "2026-04-05");   // an older tick doesn't move it back
  assert.equal(H.undoUpkeep(h, u.id, "2026-03-05"), "2026-03-10");
  const w = H.addUpkeep(h, { task: "Kettle", every: { n: 2, unit: "week" }, start: "2026-12-01" }); H.doUpkeep(h, w.id, "2026-12-01");
  assert.equal(H.upkeepDue(w), "2026-12-15");
  const b = H.upkeepBuckets(h, "2026-12-14");
  assert.deepEqual([b.overdue.length, b.soon.map((x) => x.up.task)], [1, ["Kettle"]]);
  assert.throws(() => H.addUpkeep(h, { task: "x", every: { n: 0, unit: "day" }, start: "2026-01-01" }), /whole number/);
});
test("preparedness kits: short items, use-by dates and the shopping they make", () => {
  const h = H.emptyHome(), k = H.addKit(h, "Box");
  H.addKitItem(h, k.id, { name: "Water", have: 6, want: 12, unit: "l", expires: "2027-01-10" });
  H.addKitItem(h, k.id, { name: "Soup", have: 4, want: 4, expires: "2026-12-01" });
  H.addKitItem(h, k.id, { name: "Torch", have: 2, want: 2 });
  assert.deepEqual(H.kitSummary(k, "2026-12-21"), { items: 3, short: 1, expired: 1, soon: 1, ready: false });
  assert.deepEqual(H.kitShopping(h, "2026-12-21").map((x) => [x.item.name, x.qty, x.why]), [["Water", 6, "short"], ["Soup", 4, "past its date"]]);
  assert.deepEqual(H.jobTotals({ jobs: [{ date: "2026-01-01", cost: 150 }, { date: "2026-05-01", cost: null }, { date: "2025-05-01", cost: 99 }] }), [{ year: 2026, cents: 150, jobs: 2 }, { year: 2025, cents: 99, jobs: 1 }]);
});

// ---------- tasks, dinner, links, writing ----------
test("tasks: buckets, and a repeating task moves to its next date when ticked; reopen goes back", () => {
  const list = [], t = "2026-12-21";
  const a = X.addTask(list, { title: "Late", due: "2026-12-20" }), r = X.addTask(list, { title: "Plants", due: t, rule: { unit: "day", n: 3 } });
  X.addTask(list, { title: "Someday" }); X.addTask(list, { title: "Soon", due: "2026-12-28" }); X.addTask(list, { title: "Later", due: "2026-12-29" });
  let b = X.taskBuckets(list, t);
  assert.deepEqual(Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.map((x) => x.title)])), { overdue: ["Late"], today: ["Plants"], soon: ["Soon"], later: ["Later"], someday: ["Someday"], done: [] });
  X.completeTask(list, r.id, t); assert.equal(r.due, "2026-12-24"); assert.equal(r.done, false);
  X.reopenTask(list, r.id); assert.equal(r.due, t);
  X.completeTask(list, a.id, t); assert.equal(a.done, true); b = X.taskBuckets(list, t); assert.equal(b.done.length, 1);
  assert.deepEqual(X.taskDates(r, "2026-12-21", "2026-12-30"), ["2026-12-21", "2026-12-24", "2026-12-27", "2026-12-30"]);
  assert.throws(() => X.addTask(list, { title: "x", rule: { unit: "day", n: 1 } }), /first due date/);
});
test("dinner roulette: fair over the wheel, skips the last three picks, recipes and ideas once each", () => {
  const d = X.emptyDinner(); for (const n of ["A", "B", "C", "D", "E"]) X.addIdea(d, n);
  assert.throws(() => X.addIdea(d, "a"), /already/);
  assert.deepEqual(X.wheel(d, [{ id: "r1", title: "b" }, { id: "r2", title: "Soup" }]).map((x) => x.name), ["A", "B", "C", "D", "E", "Soup"]);
  const seen = new Map();
  for (let i = 0; i < 300; i++) { const r = X.spin(d, [], "2026-12-21", () => (i % 97) / 97); const last = d.picks.slice(-4, -1).map((p) => p.name); assert.ok(!last.includes(r.choice.name)); seen.set(r.choice.name, (seen.get(r.choice.name) || 0) + 1); }
  assert.equal(seen.size, 5);
  const two = X.emptyDinner(); X.addIdea(two, "Only"); assert.equal(X.spin(two, [], "2026-12-21").choice.name, "Only");
  assert.throws(() => X.spin(X.emptyDinner(), [], "2026-12-21"), /first/);
});
test("links: only web and mail addresses are kept, written out in full", () => {
  assert.equal(X.safeUrl("example.org"), "https://example.org/"); assert.equal(X.safeUrl("http://a.example/x?y=1"), "http://a.example/x?y=1");
  assert.equal(X.safeUrl("mailto:me@example.com"), "mailto:me@example.com");
  for (const bad of ["javascript:alert(1)", "data:text/html,hi", "file:///C:/x", "ftp://x.org", "", "not a url", "https://nodot"]) assert.equal(X.safeUrl(bad), null, bad);
  const l = []; X.addLink(l, { url: "www.example.org/a" }); assert.equal(l[0].title, "example.org");
  assert.throws(() => X.addLink(l, { url: "javascript:1" }), /web address/);
});
test("writing: words add up per day, the streak counts back from today, submissions tally", () => {
  const w = X.emptyWriting(), t = "2026-12-21";
  X.logWords(w, t, 300); X.logWords(w, t, 200, "p"); X.logWords(w, "2026-12-20", 50); X.logWords(w, "2026-12-18", 10);
  assert.equal(X.wordsOn(w, t), 500); assert.equal(X.writingStreak(w, t), 2); assert.equal(X.writingStreak(w, "2026-12-22"), 2); assert.equal(X.writingStreak(w, "2026-12-23"), 0);
  X.logWords(w, "2026-12-20", -80); assert.equal(X.wordsOn(w, "2026-12-20"), 0); assert.equal(X.writingStreak(w, t), 1);
  assert.deepEqual(X.lastDays(w, t, 3).map((x) => x.words), [0, 0, 500]);
  const a = X.addSub(w, { piece: "P", venue: "V", sent: "2026-11-01" }); X.addSub(w, { piece: "Q", venue: "V", sent: "2026-12-01" });
  X.setSubStatus(w, a.id, "accepted", "2026-12-11");
  assert.equal(X.daysOut(a, t), 40); assert.deepEqual([X.subSummary(w).out, X.subSummary(w).acceptRate], [1, 100]);
  assert.throws(() => X.logWords(w, t, 1.5), /whole number/);
});
test("quick add for the new apps", () => {
  assert.deepEqual(X.quickMore("spent 12.50 on lunch", "2026-12-21"), { kind: "expense", amount: "12.50", note: "lunch", date: "2026-12-21" });
  assert.equal(X.quickMore("$4 coffee", "2026-12-21").note, "coffee");
  assert.equal(X.quickMore("earned 200 for the logo job", "2026-12-21").note, "the logo job");
  assert.deepEqual(X.quickMore("wrote 800 words", "2026-12-21"), { kind: "words", words: 800, note: "", date: "2026-12-21" });
  assert.equal(X.quickMore("todo ring the plumber", "2026-12-21").title, "ring the plumber");
  assert.equal(X.quickMore("buy milk", "2026-12-21"), null); assert.equal(X.quickMore("dentist tue 9:30", "2026-12-21"), null);
});

// ---------- charts ----------
test("bar chart marks are to scale from a zero baseline, and every group has a focusable readout", () => {
  const groups = [{ label: "Jan", values: [100, 50], tip: "Jan: in 100, out 50" }, { label: "Feb", values: [0, 380], tip: "Feb" }];
  const L = V.barLayout(groups, 2, { width: 500, height: 220 });
  assert.equal(L.ticks.lo, 0); assert.ok(L.ticks.hi >= 380);
  const base = L.plot.top + L.plot.h, per = L.plot.h / L.ticks.hi;
  for (const g of L.groups) for (const b of g.bars) { assert.ok(Math.abs(b.h - b.v * per) < 1e-9); assert.ok(Math.abs(b.y + b.h - base) < 1e-9); }
  assert.ok(Math.abs(L.groups[0].bars[0].h / L.groups[0].bars[1].h - 2) < 1e-9);
  const svg = V.barChart({ groups, series: [{ name: "In", cls: "s1" }, { name: "Out", cls: "s2" }] });
  assert.equal((svg.match(/tabindex="0"/g) || []).length, 2); assert.match(svg, /aria-label="Jan: in 100, out 50"/);
  assert.equal((svg.match(/class="bar /g) || []).length, 3);   // the zero bar draws nothing
});
test("nice ticks cover the data with round steps", () => {
  assert.deepEqual(V.niceTicks(0, 380, 4).ticks, [0, 100, 200, 300, 400]);
  assert.deepEqual(V.niceTicks(4470, 4620, 4).ticks, [4450, 4500, 4550, 4600, 4650]);
  const t = V.niceTicks(5, 5); assert.ok(t.lo < 5 && t.hi > 5);
  assert.deepEqual(V.niceTicks(0, 0).ticks, [0, 0.25, 0.5, 0.75, 1]);
});
test("line chart x is proportional to time and y to value", () => {
  const pts = [{ date: "2026-01-01", value: 10 }, { date: "2026-01-11", value: 20 }, { date: "2026-01-31", value: 15 }];
  const L = V.lineLayout(pts, { width: 400, height: 200 });
  const [a, b, c] = L.pts;
  assert.ok(Math.abs((b.x - a.x) / (c.x - a.x) - 10 / 30) < 1e-9);
  assert.ok(Math.abs((a.y - c.y) / (a.y - b.y) - 0.5) < 1e-9);
  assert.equal((V.lineChart({ points: pts.map((p) => ({ ...p, tip: p.date })) }).match(/tabindex="0"/g) || []).length, 3);
});

// ---------- feeds into the calendar, and backups ----------
test("the sample desk feeds dated items from every new app into the calendar", () => {
  const t = "2026-12-21", S = C.demoState(t), items = F.dueItems(S, D.addDays(t, -31), D.addDays(t, 60), t);
  for (const app of ["pets", "home", "money", "tasks"]) assert.ok(items.some((x) => x.app === app), app);
  assert.ok(items.some((x) => x.late)); assert.ok(items.every((x, i) => !i || items[i - 1].date <= x.date));
  const garden = F.dueItems(S, `${t.slice(0, 4)}-01-01`, `${t.slice(0, 4)}-12-31`, t).filter((x) => x.app === "garden");
  assert.ok(garden.some((x) => /first harvest/.test(x.title)));
  assert.ok(F.searchMore(S, "washing").some((x) => x.app === "home")); assert.ok(F.searchMore(S, "tangelo").some((x) => x.app === "pets"));
});
test("backups: version 2 round trips; a version 1 backup loads with the new apps empty; merging keeps both sides", () => {
  const t = "2026-12-21", demo = C.demoState(t), back = C.normalize(JSON.parse(JSON.stringify(demo)), t);
  assert.equal(back.version, C.VERSION); assert.deepEqual(back.money, demo.money); assert.deepEqual(back.home, demo.home); assert.deepEqual(back.pets, demo.pets);
  const v1 = { format: "real-world-terminal", version: 1, lists: demo.lists, recipes: demo.recipes, notes: demo.notes, settings: { wallpaper: "night" } };
  const old = C.normalize(v1, t);
  assert.equal(old.version, 2); assert.equal(old.lists.length, demo.lists.length); assert.equal(old.settings.wallpaper, "night");
  assert.deepEqual([old.money.tx.length, old.home.assets.length, old.pets.pets.length, old.tasks.length], [0, 0, 0, 0]);
  assert.equal(old.garden.packets.length, 12);   // the starter packets
  const mine = C.normalize(v1, t), r = C.mergeStates(mine, demo);
  assert.equal(r.state.money.tx.length, demo.money.tx.length); assert.equal(r.state.pets.pets.length, 3); assert.equal(r.state.lists.length, demo.lists.length);
  // upkeep ticks from both sides survive
  const a = C.normalize(JSON.parse(JSON.stringify(demo)), t), b = C.normalize(JSON.parse(JSON.stringify(demo)), t), id = a.home.upkeep[0].id;
  H.doUpkeep(a.home, id, "2026-12-01"); H.doUpkeep(b.home, id, "2026-12-02");
  assert.ok(["2026-12-01", "2026-12-02"].every((d) => C.mergeStates(a, b).state.home.upkeep[0].history.includes(d)));
});
