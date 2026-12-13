// The Wiki Book Editor must agree with the Unity package: these examples are the same as in
// unity-kit/package/Tests/Editor/KitTests.cs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lineCode, scriptCodes, search, categories, clean, find, parseBook, bookJson, check, moveCategory, DEMO, HOW_TO, CONTROLS } from "../unity-kit/core.js";

const e = (category, title, body = "", tags = []) => ({ category, title, body, icon: "", tags, see: [] });

test("line codes match the C# reference vectors", () => {
  assert.equal(lineCode("TLD", "Hello there."), "TLD-2EF55");
  assert.equal(lineCode("Q", "Find the lighthouse keeper"), "Q-16857");
  assert.equal(lineCode("NPC", "  Café au lait?  "), "NPC-8FB62");
  assert.equal(lineCode("A", ""), "");
  assert.equal(lineCode("A", "   "), "");
});

test("the C# tests' vectors are really in the C# tests", () => {
  const cs = readFileSync(new URL("../unity-kit/package/Tests/Editor/KitTests.cs", import.meta.url), "utf8");
  for (const code of ["TLD-2EF55", "Q-16857", "NPC-8FB62"]) assert.ok(cs.includes(`"${code}"`), code);
});

test("script codes skip blank lines and keep speakers apart", () => {
  const rows = scriptCodes("Keeper: The lamp has not gone out in forty years.\n\nYou: Then why does it flicker?\nA line with no speaker", "DEMO");
  assert.deepEqual(rows.map((r) => [r.n, r.speaker, r.code]), [[1, "Keeper", "DEMO-5BD5F"], [3, "You", "DEMO-BA587"], [4, "", lineCode("DEMO", "A line with no speaker")]]);
  assert.equal(scriptCodes("Keeper: Hi", "X", { speakers: false })[0].code, lineCode("X", "Keeper: Hi"));
});

test("search ranks titles, then tags, then text, and needs every word", () => {
  const all = [e("Creatures", "Rain frog", "Sings before storms."), e("Creatures", "Mossback", "Slow, friendly.", ["rain"]), e("Places", "Pond", "Fills up when it rains."), e("Places", "Hill", "Dry all year.")];
  assert.deepEqual(search(all, "rain").map((x) => x.title), ["Rain frog", "Mossback", "Pond"]);
  assert.equal(search(all, "rain sings").length, 1);
  assert.equal(search(all, "  ").length, 4);
});

test("categories: How to play first, the order list, the rest alphabetically, Controls last", () => {
  const all = [e(CONTROLS, "Moving"), e("Areas", "Old Pier"), e("Creatures", "Mossback"), e(HOW_TO, "About"), e("birds", "Wren")];
  assert.deepEqual(categories(all, ["Creatures"]), [HOW_TO, "Creatures", "Areas", "birds", CONTROLS]);
});

test("on-screen text is cleaned like GameWiki.Clean", () => {
  for (const [raw, want] of [["Map  M", "Map"], ["Guide  F1", "Guide"], ["<b>Mossback</b> (3)", "Mossback"], ["TAV-2EF55 Hello there", "Hello there"], ["Coins: 120", "Coins"], ["Lantern oil\nKeeps a lantern lit", "Lantern oil"]])
    assert.equal(clean(raw), want, raw);
});

test("find picks the most specific page", () => {
  const all = [e("Shop", "Lantern oil"), e("Shop", "Lantern")];
  assert.equal(find(all, "<b>Lantern</b>  L").title, "Lantern");
  assert.equal(find(all, "Buy lantern oil (2)").title, "Lantern oil");
  assert.equal(find(all, "Telescope"), null);
});

test("books round-trip, and older short-key books still load", () => {
  const book = parseBook(bookJson(DEMO));
  assert.deepEqual(book.entries.map((x) => x.title), DEMO.entries.map((x) => x.title));
  assert.equal(book.title, "Field Guide");
  const short = parseBook('{"entries":[{"c":"Birds","t":"Heron","b":"Tall.","k":["water"],"s":["Wren"]}]}');
  assert.deepEqual(short.entries[0], { category: "Birds", title: "Heron", body: "Tall.", icon: "", tags: ["water"], see: ["Wren"] });
  const json = JSON.parse(bookJson(short));
  assert.deepEqual(Object.keys(json.entries[0]), ["category", "title", "body", "tags", "see"], "empty icon left out");
  assert.throws(() => parseBook("{ nope"), /Not valid JSON/);
  assert.throws(() => parseBook("[]"), /JSON object/);
});

test("check flags what the game would show oddly", () => {
  const msgs = check(DEMO).map((w) => `${w.i}:${w.level}:${w.msg}`);
  assert.ok(msgs.some((m) => m.startsWith("7:warn:No text yet")), msgs.join("\n"));
  assert.ok(msgs.some((m) => m.includes('"Ferry ticket"')));
  const dup = { ...DEMO, entries: [...DEMO.entries, e("Creatures", "Mossback", "again")] };
  assert.ok(check(dup).some((w) => w.level === "bad" && /Same category and title as card 2/.test(w.msg)));
  assert.ok(check({ ...DEMO, entries: [e("A", "X", "<u>under</u>")] }).some((w) => /can't show/.test(w.msg)));
});

test("categories can be reordered", () => {
  const book = JSON.parse(JSON.stringify(DEMO));
  moveCategory(book, "Items", -1);
  assert.deepEqual(categories(book.entries, book.order).slice(1), ["Creatures", "Items", "Places"]);
});

// the Unity tests load this same file (BookFromTheEditorLoadsInUnity) and expect these same results
export const SHARED = { rain: ["Rain frog", "Mossback", "Pond"], pier: ["Old Pier", "Your first day"], "lantern night": ["Lantern moth", "Lantern oil"] };
test("the Unity tests' fixture is exactly what the editor saves", () => {
  const fixture = readFileSync(new URL("../unity-kit/package/Tests/Editor/Fixtures/field-guide.json", import.meta.url), "utf8");
  assert.equal(fixture.replace(/\r\n/g, "\n"), bookJson(DEMO));
  const book = parseBook(fixture);
  for (const [q, want] of Object.entries(SHARED)) assert.deepEqual(search(book.entries, q).map((x) => x.title), want, q);
  assert.deepEqual(categories(book.entries, book.order), [HOW_TO, "Creatures", "Places", "Items"]);
});
