// Real World Terminal: the rules behind the tools (no DOM).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as C from "../real-world-terminal/core.js";

const WED = "2026-12-09";   // a Wednesday
const now = new Date(2026, 11, 9, 10, 0);   // Wed 9 Dec 2026, 10:00 local

test("dates: weeks start on Monday and survive clock changes", () => {
  assert.equal(C.dow(WED), 2);
  assert.equal(C.weekStart(WED), "2026-12-07");
  assert.equal(C.addDays("2026-03-28", 2), "2026-03-30");
  assert.equal(C.addDays("2026-10-24", 7), "2026-10-31");
  assert.equal(C.daysBetween("2026-02-27", "2026-03-02"), 3);
  assert.equal(C.shortDate(WED), "Wed 9 Dec");
});

test("recipe maths: parse, format, scale and split lines", () => {
  assert.equal(C.parseQty("1 1/2"), 1.5);
  assert.equal(C.parseQty("1½"), 1.5);
  assert.equal(C.parseQty("a few"), null);
  assert.equal(C.formatQty(0.333), "1/3");
  assert.equal(C.formatQty(2.5), "2 1/2");
  assert.equal(C.formatQty(1.99), "2");
  assert.equal(C.formatQty(0.42), "0.4");
  assert.equal(C.scaleLine("1 1/2 cups flour", 2), "3 cups flour");
  assert.equal(C.scaleLine("2-3 eggs", 2), "4-6 eggs");
  assert.equal(C.scaleLine("salt to taste", 3), "salt to taste");
  assert.deepEqual(C.splitLine("2 tins chopped tomatoes"), { qty: "2", unit: "tins", name: "chopped tomatoes" });
  assert.deepEqual(C.splitLine("1 pinch of salt"), { qty: "1", unit: "pinch", name: "salt" });
  assert.deepEqual(C.splitLine("3 onions"), { qty: "3", unit: "", name: "onions" });
  assert.equal(C.stepMinutes("Simmer for 20 minutes."), 20);
  assert.equal(C.stepMinutes("Prove for 1 hour"), 60);
  assert.equal(C.stepMinutes("Season well"), 0);
});

test("words: keys fold plurals and cleaning", () => {
  assert.equal(C.key("Tomatoes"), C.key("tomato"));
  assert.equal(C.key("Onions, finely chopped"), "onion");
  assert.equal(C.key("glass"), "glass");
  assert.equal(C.key("Berries"), "berry");
  assert.equal(C.cleanName("salt to taste"), "salt");
  assert.equal(C.unit("Tablespoons"), "tbsp");
});

test("shopping lists: groups, moves inside a group, templates and aisles", () => {
  const l = C.newList("Shop");
  const a = C.addEntry(l, "Milk", "2", "l", "Dairy"), b = C.addEntry(l, "Apples", "", "", "Fruit & veg"), c = C.addEntry(l, "Eggs", "", "", "Dairy");
  assert.deepEqual(C.byCategory(l).map((g) => g.category), ["Dairy", "Fruit & veg"]);
  assert.equal(C.display(a), "2 l Milk");
  assert.ok(C.moveInGroup(l, c.id, -1));
  assert.deepEqual(C.byCategory(l)[0].items.map((e) => e.label), ["Eggs", "Milk"]);
  assert.ok(!C.moveInGroup(l, b.id, -1), "alone in its group");
  a.done = true;
  const copy = C.newInstance(l, "Next week");
  assert.equal(copy.entries.length, 3);
  assert.ok(copy.entries.every((e) => !e.done));
  assert.equal(copy.templateId, l.id);
  assert.deepEqual(C.byAisle(l, ["fruit & veg", "Dairy"]).map((g) => g.category), ["Fruit & veg", "Dairy"]);
  const aisles = C.moveAisle([], ["Dairy", "Fruit & veg"], "Fruit & veg", -1);
  assert.deepEqual(aisles, ["Fruit & veg", "Dairy"]);
});

test("pantry and the grocery brain", () => {
  const p = { items: [] };
  C.pantryAdd(p, "Rice", "Cupboard", true).have = false;
  C.pantryAdd(p, "Salt", "Cupboard", true);
  assert.ok(C.pantryHas(p, "salt"));
  const l = C.newList("Shop");
  assert.equal(C.addLowTo(p, l), 1);
  assert.equal(C.addLowTo(p, l), 0, "not twice");
  l.entries[0].done = true;
  assert.equal(C.restock(p, l), 1);
  assert.ok(C.pantryHas(p, "rice"));
  const old = C.newList("Old"); C.addEntry(old, "Oat milk", "", "", "Drinks"); C.addEntry(old, "Oranges", "", "", "Fruit & veg");
  const brain = C.brainFrom([old, l], p);
  assert.deepEqual(brain.suggest("o").map((s) => s.label), ["Oat milk", "Oranges"]);
  assert.deepEqual(brain.suggest("milk").map((s) => s.label), ["Oat milk"]);
  assert.equal(brain.category("oat milk"), "Drinks");
  assert.equal(brain.category("Cheddar"), "Dairy");
  assert.equal(C.guessCategory("kitchen roll"), "Household");
});

test("recipes: ingredients keep ids, go to a list once, scaled", () => {
  const r = C.newRecipe("Soup"); r.servings = 2;
  C.setIngredients(r, "2 onions\n1 tin tomatoes");
  const id = r.ingredients[0].id;
  C.setIngredients(r, "2 onions\n1 tin tomatoes\nsalt");
  assert.equal(r.ingredients[0].id, id);
  const l = C.newList("Shop");
  assert.equal(C.addRecipeToList(r, r.ingredients.map((i) => i.id), 2, l), 3);
  assert.equal(C.addRecipeToList(r, r.ingredients.map((i) => i.id), 2, l), 0);
  assert.equal(C.display(l.entries[0]), "4 onions");
  assert.equal(l.entries[0].category, "Fruit & veg");
  assert.equal(l.entries[1].unit, "tin");
});

test("meal plan: shopping combines the week and skips the pantry", () => {
  const a = C.newRecipe("A"); a.servings = 2; C.setIngredients(a, "2 onions\n1 tsp cumin\nsalt to taste");
  const b = C.newRecipe("B"); b.servings = 4; C.setIngredients(b, "1 onion, chopped\n2 tsp cumin\n2-3 eggs");
  const plan = { slots: [] };
  C.putMeal(plan, "2026-12-07", "dinner", a, 4);
  C.putMeal(plan, "2026-12-08", "dinner", b);
  C.putMeal(plan, "2026-12-08", "dinner", b, 4);   // replaces, not adds
  assert.equal(plan.slots.length, 2);
  const lines = C.mealShopping(plan, [a, b]);
  const onion = lines.find((l) => l.key === "onion");
  assert.equal(onion.qty, "5"); assert.deepEqual(onion.recipes, ["A", "B"]);
  assert.equal(lines.find((l) => l.key === "cumin").qty, "4");
  assert.equal(lines.find((l) => l.key === "salt").qty, "");
  assert.equal(lines.find((l) => l.key === "egg").qty, "2-3");
  const list = C.newList("Shop"), pantry = { items: [] }; C.pantryAdd(pantry, "salt");
  assert.deepEqual(C.addMealShopping(plan, "w", [a, b], list, pantry), { added: 3, updated: 0, skipped: 1 });
  C.putMeal(plan, "2026-12-09", "lunch", a, 2);
  assert.deepEqual(C.addMealShopping(plan, "w", [a, b], list, pantry), { added: 0, updated: 2, skipped: 1 });
  assert.equal(list.entries.find((e) => C.key(e.label) === "onion").qty, "7");
});

test("chores: weeks, every other week, rotation, ticks, summary and streak", () => {
  const ch = C.newChart("House");
  const a = C.addMember(ch, "A"), b = C.addMember(ch, "B");
  const bins = C.addChore(ch, "Bins", "", [2], "2026-12-07", 1, [a.id, b.id]);
  C.addChore(ch, "Car", a.id, [6], "2026-12-07", 2);
  let w = C.choreWeek(ch, WED);
  assert.deepEqual(w.map((o) => o.chore.name + " " + o.date), ["Bins 2026-12-09", "Car 2026-12-13"]);
  assert.equal(w[0].memberId, a.id);
  const next = C.choreWeek(ch, "2026-12-14");
  assert.deepEqual(next.map((o) => o.chore.name), ["Bins"], "the car is every other week");
  assert.equal(next[0].memberId, b.id, "rotation takes turns");
  assert.equal(C.choreWeek(ch, "2026-11-30").length, 0, "nothing before it starts");
  assert.ok(C.toggleChore(ch, w[0]));
  w = C.choreWeek(ch, WED);
  assert.ok(w[0].done);
  assert.deepEqual(C.choreSummary(ch, WED).map((s) => [s.memberId === a.id, s.done, s.due]), [[true, 1, 2]]);
  assert.equal(C.choreStreak(ch, WED), 1);
  assert.equal(C.choreStreak(ch, "2026-12-12"), 1, "days with nothing due don't break it");
  assert.ok(!C.toggleChore(ch, w[0]));
  assert.equal(C.choreStreak(ch, WED), 0);
  bins.archived = true;
  assert.equal(C.choreWeek(ch, "2026-12-14").length, 0);
});

test("calendar: repeats, spans, reminders", () => {
  const e = C.newEvent("Rent", "2026-01-31"); e.repeat = "monthly";
  assert.ok(C.startsOn(e, "2026-03-31"));
  assert.ok(!C.occursOn(e, "2026-02-28"), "no 31st in February");
  const leap = C.newEvent("Leap", "2024-02-29"); leap.repeat = "yearly";
  assert.ok(!C.startsOn(leap, "2025-02-28")); assert.ok(C.startsOn(leap, "2028-02-29"));
  const trip = C.newEvent("Trip", "2026-12-11", ""); trip.endDate = "2026-12-14";
  assert.equal(C.spanDays(trip), 3);
  assert.ok(C.occursOn(trip, "2026-12-13")); assert.ok(!C.occursOn(trip, "2026-12-15"));
  const w = C.newEvent("Club", "2026-12-02", "19:00"); w.repeat = "weekly";
  assert.deepEqual(C.eventsOn([trip, w], "2026-12-09").map((x) => x.title), ["Club"]);
  const dent = C.newEvent("Dentist", WED, "10:30"); dent.remind = 60;
  assert.equal(C.dueReminders([dent], now, {}).length, 1);
  assert.equal(C.dueReminders([dent], now, { [dent.id + "@" + WED]: 1 }).length, 0);
  assert.equal(C.dueReminders([dent], new Date(2026, 11, 9, 9, 0), {}).length, 0);
  const allDay = C.newEvent("Bins", WED); allDay.remind = 0;
  assert.equal(C.reminderAt(allDay, WED).getHours(), 9);
});

test("calendar: .ics export and import round trip", () => {
  const a = C.newEvent("Dentist, checkup", "2026-12-10", "09:30"); a.notes = "Bring card;\nask about x-ray";
  const b = C.newEvent("Holiday", "2026-12-20"); b.endDate = "2026-12-23"; b.repeat = "yearly";
  const ics = C.toIcs([a, b]);
  assert.match(ics, /SUMMARY:Dentist\\, checkup/);
  assert.match(ics, /DTEND;VALUE=DATE:20261224/);
  const back = C.parseIcs(ics);
  assert.deepEqual(back.map((e) => [e.title, e.date, e.time, e.endDate, e.repeat]),
    [["Dentist, checkup", "2026-12-10", "09:30", "", "none"], ["Holiday", "2026-12-20", "", "2026-12-23", "yearly"]]);
  assert.equal(back[0].notes, "Bring card;\nask about x-ray");
  const folded = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:abc\nSUMMARY:Long\n  title\nDTSTART:20261210T100000\nRRULE:FREQ=WEEKLY;INTERVAL=2\nEND:VEVENT\nEND:VCALENDAR";
  const f = C.parseIcs(folded)[0];
  assert.equal(f.title, "Long title"); assert.equal(f.repeat, "none", "every-other-week imports once"); assert.equal(f.uidRef, "ics:abc");
});

test("timers and focus", () => {
  const ts = []; const t = C.addTimer(ts, "Tea", 240);
  C.startTimer(t, 0);
  assert.equal(C.remaining(t, 60000), 180);
  C.pauseTimer(t, 60000); assert.equal(C.remaining(t, 999999), 180);
  C.startTimer(t, 100000);
  assert.deepEqual(C.tickTimers(ts, 279000), []);
  assert.equal(C.tickTimers(ts, 280000).length, 1);
  assert.equal(t.state, "done");
  assert.equal(C.clock(3725), "1:02:05"); assert.equal(C.clock(65), "01:05");
  const f = C.newFocus(); f.longEvery = 2;
  assert.deepEqual(C.focusFinished(f, WED, 25), { minutes: 5, isLong: false });
  assert.deepEqual(C.focusFinished(f, WED, 25), { minutes: 15, isLong: true });
  assert.equal(C.focusDay(f, WED).minutes, 50);
  C.focusFinished(f, "2026-12-08", 25);
  assert.equal(C.focusStreak(f, WED), 2);
  assert.equal(C.focusStreak(f, "2026-12-10"), 2, "today not started yet");
});

test("notes: checklists and the read view", () => {
  const text = "# Jobs\n[x] Pots\n- [ ] Herbs\n  [ ] Gutters";
  assert.deepEqual(C.openItems(text), ["Herbs", "Gutters"]);
  assert.deepEqual(C.checkProgress(text), { done: 1, all: 3 });
  const t2 = C.toggleCheck(text, 2);
  assert.equal(t2.split("\n")[2], "- [x] Herbs");
  assert.equal(C.toggleCheck(t2, 0), t2, "a heading isn't a checkbox");
  assert.deepEqual(C.openItems("- bread\n- jam\nnot this"), ["bread", "jam"]);
  assert.equal(C.noteHtml("**a** <b> _c_"), "<b>a</b> &lt;b&gt; <i>c</i>");
  assert.equal(C.noteHtml("## Hi"), '<strong class="note-h">Hi</strong>');
});

test("calculator", () => {
  assert.equal(C.calc("12*3+4").value, 40);
  assert.equal(C.calc("2^3^2").value, 512);
  assert.equal(C.calc("-(2+3)×2").value, -10);
  assert.equal(C.calc("7,5÷2").value, 3.75);
  assert.match(C.calc("1/0").error, /zero/);
  assert.match(C.calc("(1+2").error, /bracket/);
  assert.equal(C.formatNumber(0.1 + 0.2), "0.3");
});

test("quick add understands shopping, timers, events and notes", () => {
  const q = (s) => C.quickParse(s, now);
  assert.deepEqual(q("buy milk 2l"), { kind: "grocery", title: "milk", qty: "2", unit: "l" });
  assert.deepEqual(q("+2 tins tomatoes"), { kind: "grocery", title: "tomatoes", qty: "2", unit: "tins" });
  assert.deepEqual(q("tea 4 min"), { kind: "timer", seconds: 240, title: "tea" });
  assert.deepEqual(q("timer 10 pasta"), { kind: "timer", seconds: 600, title: "pasta" });
  assert.deepEqual(q("dentist tue 9:30"), { kind: "event", title: "Dentist", date: "2026-12-15", time: "09:30" });
  assert.deepEqual(q("call mum at 8pm"), { kind: "event", title: "Call mum", date: WED, time: "20:00" });
  assert.deepEqual(q("standup 9am"), { kind: "event", title: "Standup", date: "2026-12-10", time: "09:00" }, "past today = tomorrow");
  assert.deepEqual(q("party on 3 jan"), { kind: "event", title: "Party", date: "2027-01-03", time: "" });
  assert.equal(q("next wed swim").date, "2026-12-16");
  assert.deepEqual(q("note: ring the plumber"), { kind: "note", title: "ring the plumber" });
  assert.equal(q("lentils").kind, "none");
  assert.equal(C.describeQuick(q("dentist tue 9:30")), 'Add "Dentist" to the calendar on Tue 15 Dec at 09:30');
});

test("search finds everything, best first", () => {
  const s = C.demoState(WED);
  const hits = C.search(s, "soup");
  assert.equal(hits[0].title, "Tomato and lentil soup");
  assert.ok(C.search(s, "lentils").some((h) => h.app === "shopping"));
  assert.ok(C.search(s, "bins").some((h) => h.app === "chores"));
  assert.ok(C.search(s, "dentist").some((h) => h.app === "calendar"));
  assert.ok(C.search(s, "herbs").some((h) => h.app === "notes"));
  assert.deepEqual(C.search(s, ""), []);
});

test("exports: CSV, Markdown, print pages", () => {
  const l = C.newList("Shop"); C.addEntry(l, 'Chips, "big"', "1", "", "Frozen").done = true; C.addEntry(l, "Milk", "", "", "Dairy");
  assert.equal(C.listCsv(l).split("\n")[1], 'yes,"Chips, ""big""",1,,Frozen,');
  assert.match(C.listMarkdown(l, ["Dairy"]), /^# Shop\n\n## Dairy\n\n- \[ \] Milk\n\n## Frozen\n\n- \[x\] 1 Chips/);
  assert.match(C.listPrint(l, [], false), /class="done"/);
  assert.doesNotMatch(C.listPrint(l, [], true), /class="done"/);
  const s = C.demoState(WED);
  assert.match(C.chorePrint(s.charts[0], WED), /Bins out/);
  assert.match(C.recipeMarkdown(s.recipes[0], 2), /- 4 onions, chopped/);
  assert.match(C.recipePrint(s.recipes[0]), /<ol><li>Soften/);
  assert.match(C.notesMarkdown(s.notes), /## Garden jobs/);
});

test("the demo desk is whole and backups merge without losing anything", () => {
  const s = C.demoState(WED);
  assert.equal(JSON.stringify(C.normalize(JSON.parse(JSON.stringify(s)))), JSON.stringify(s));
  const shop = s.lists[0];
  assert.ok(shop.entries.some((e) => e.sourceRecipe.startsWith("meals:")), "the meal plan went on the list");
  assert.ok(shop.entries.some((e) => e.notes === "staple"), "run-out staples went on the list");
  assert.ok(!shop.entries.some((e) => C.key(e.label) === "salt"), "the pantry has salt");
  const mine = JSON.parse(JSON.stringify(s)), theirs = JSON.parse(JSON.stringify(s));
  theirs.notes[0].text += "\n[ ] New line"; theirs.notes[0].modified = "2999-01-01T00:00:00Z";
  theirs.notes.push(C.newRecord("note", "Only theirs", { text: "x" }));
  theirs.charts[0].done.push({ key: "zzz@2026-12-01" });
  mine.lists[0].title = "Renamed here"; mine.lists[0].modified = "2999-01-01T00:00:00Z";
  const { state, added, updated } = C.mergeStates(mine, theirs);
  assert.equal(added, 1); assert.ok(updated >= 1);
  assert.match(state.notes[0].text, /New line/);
  assert.equal(state.lists[0].title, "Renamed here");
  assert.ok(state.charts[0].done.some((d) => d.key === "zzz@2026-12-01"));
  assert.equal(C.normalize(null).format, "real-world-terminal");
  assert.equal(C.normalize({ lists: "nope" }).lists.length, 0);
});

// ---- audit 2026-12-12: percentages, numeric dates, reminders, repeats ----
test("the calculator reads percentages and 1e3", () => {
  assert.equal(C.calc("10%").value, 0.1);
  assert.equal(C.calc("200*10%").value, 20);
  assert.equal(C.calc("50+10%").value, 55);
  assert.equal(C.calc("50-20%").value, 40);
  assert.equal(C.calc("7 % 3").value, 1);
  assert.equal(C.calc("1e3+1").value, 1001);
});

test("quick add: numeric dates, 'the 1st', bare 'at 5' and reminders", () => {
  const now = new Date(2026, 11, 12, 10, 0);
  const q = (s, o) => C.quickParse(s, now, o);
  assert.equal(q("bday 25/12").date, "2026-12-25");
  assert.equal(q("bday 12/25").date, "2026-12-25");
  assert.equal(q("trip 1/2", { dayFirst: true }).date, "2027-02-01");
  assert.equal(q("trip 1/2", { dayFirst: false }).date, "2027-01-02");
  assert.equal(q("pay rent on the 31st").date, "2026-12-31");
  const r = q("remind me to call bob at 5");
  assert.deepEqual([r.kind, r.title, r.time, r.remind], ["event", "Call bob", "17:00", 0]);
  assert.equal(q("breakfast meeting at 9").time, "09:00");
});

test("quick add: timers say what they are for", () => {
  const now = new Date(2026, 11, 12, 10, 0);
  assert.equal(C.quickParse("pick up kids in 20 minutes", now).title, "pick up kids");
  const t = C.quickParse("remind me in 10 min to stretch", now);
  assert.deepEqual([t.kind, t.seconds, t.title], ["timer", 600, "stretch"]);
});

test("quick add: repeats and several weekdays", () => {
  const now = new Date(2026, 11, 12, 10, 0);
  const g = C.quickParse("gym mon wed fri 6am", now);
  assert.deepEqual(g.dates, ["2026-12-14", "2026-12-16", "2026-12-18"]);
  assert.equal(g.repeat, "weekly"); assert.equal(g.time, "06:00"); assert.equal(g.title, "Gym");
  const rent = C.quickParse("pay rent every month on the 1st", now);
  assert.deepEqual([rent.title, rent.date, rent.repeat], ["Pay rent", "2027-01-01", "monthly"]);
  assert.equal(C.quickParse("stretch daily 7am", now).repeat, "daily");
  assert.equal(C.quickParse("bins every tuesday", now).repeat, "weekly");
  assert.match(C.describeQuick(g), /Mon 14 Dec, Wed 16 Dec, Fri 18 Dec at 06:00, every week/);
});

test("daily events repeat every day and survive .ics", () => {
  const e = C.newEvent("Walk", "2026-12-12", "07:00"); e.repeat = "daily";
  assert.ok(C.occursOn(e, "2026-12-20"));
  const back = C.parseIcs(C.toIcs([e]));
  assert.equal(back[0].repeat, "daily");
});
