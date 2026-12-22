// Real World Terminal: the rules behind the everyday tools (shopping lists, pantry, recipes, meal plans, chore charts,
// calendar, timers and focus sessions, notes, the calculator, quick add and search) and their exports. No DOM here:
// app.js draws the desktop, tests/real-world-terminal.test.mjs checks these rules. MIT licence.
//
// Dates are LOCAL calendar dates written "YYYY-MM-DD"; all date maths runs on UTC midnights so a chore "on Tuesday"
// stays on Tuesday through clock changes. Timers keep an absolute end time (ms), so reloading the page doesn't lose them.

import * as HM from "./home.js";
import * as MN from "./money.js";
import * as PT from "./pets.js";
import * as PTS from "./pets-sample.js";
import * as GD from "./garden.js";
import * as GDS from "./garden-sample.js";
import * as HS from "./house.js";

// ======================================================== small helpers
export const uid = (prefix) => prefix + "-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
const pad = (n) => String(n).padStart(2, "0");
const blank = (s) => !s || !String(s).trim();
export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ======================================================== dates
const DAY = 86400000;
/** "YYYY-MM-DD" -> UTC ms of that midnight. */
export function P(s) { const [y, m, d] = String(s).split("-").map(Number); return Date.UTC(y, m - 1, d); }
/** UTC ms (or a Date read as UTC) -> "YYYY-MM-DD". */
export function D(ms) { const t = new Date(ms); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; }
/** Today's local date as "YYYY-MM-DD". */
export function today(now = new Date()) { return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`; }
export const addDays = (s, n) => D(P(s) + n * DAY);
export const daysBetween = (a, b) => Math.round((P(b) - P(a)) / DAY);
/** 0 = Monday ... 6 = Sunday. */
export const dow = (s) => (new Date(P(s)).getUTCDay() + 6) % 7;
export const weekStart = (s) => addDays(s, -dow(s));
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();   // m is 1-12
/** "Tue 3 Mar" */
export function shortDate(s) { const t = new Date(P(s)); return `${DAY_NAMES[dow(s)].slice(0, 3)} ${t.getUTCDate()} ${MONTH_NAMES[t.getUTCMonth()].slice(0, 3)}`; }
export function longDate(s) { const t = new Date(P(s)); return `${DAY_NAMES[dow(s)]} ${t.getUTCDate()} ${MONTH_NAMES[t.getUTCMonth()]} ${t.getUTCFullYear()}`; }

// ======================================================== words
const UNIT_ALIAS = { cups: "cup", tablespoons: "tbsp", tablespoon: "tbsp", teaspoons: "tsp", teaspoon: "tsp", grams: "g", gram: "g",
  litres: "l", liters: "l", litre: "l", liter: "l", lbs: "lb", pinches: "pinch", cloves: "clove", cans: "can", tins: "tin",
  slices: "slice", handfuls: "handful", packs: "pack", sticks: "stick", bunches: "bunch" };
export function unit(u) { u = String(u ?? "").trim().replace(/\.+$/, "").toLowerCase(); return UNIT_ALIAS[u] ?? u; }
/** "Onions, finely chopped" -> "Onions"; "salt to taste" -> "salt". */
export function cleanName(name) {
  let n = String(name ?? "").trim(); let c = n.indexOf(","); if (c > 0) n = n.slice(0, c); c = n.indexOf("("); if (c > 0) n = n.slice(0, c);
  n = n.replace(/\s+(to taste|as needed|for serving|for garnish|optional)\s*$/i, "");
  return n.trim();
}
/** A matching key: lower case, cleaned, simple plurals folded ("Tomatoes" == "tomato", "eggs" == "egg"). */
export function key(name) {
  const words = cleanName(name).toLowerCase().replace(/\s+/g, " ").split(" ");
  let last = words[words.length - 1];
  if (last.length > 4 && last.endsWith("oes")) last = last.slice(0, -2);
  else if (last.length > 4 && last.endsWith("ies")) last = last.slice(0, -3) + "y";
  else if (last.length > 3 && last.endsWith("s") && !last.endsWith("ss")) last = last.slice(0, -1);
  words[words.length - 1] = last;
  return words.join(" ");
}

// ======================================================== recipe maths
const UNI = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875 };
const QTY = /^(\s*)(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔⅛⅜⅝⅞])?|[½¼¾⅓⅔⅛⅜⅝⅞])(?:\s*(?:-|–|to)\s*(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔⅛⅜⅝⅞]))?/;
const UNITS = new Set(["cups", "cup", "tbsp", "tablespoons", "tablespoon", "tsp", "teaspoons", "teaspoon", "kg", "g", "grams", "ml", "l",
  "litres", "liters", "oz", "lb", "lbs", "pinch", "pinches", "cloves", "clove", "cans", "can", "tins", "tin", "slices", "slice", "handful",
  "handfuls", "bunch", "packs", "pack", "sticks", "stick"]);
const NUM = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/** "1 1/2", "3/4", "2.5", "1½", "½" -> a number; anything else -> null. */
export function parseQty(s) {
  s = String(s ?? "").trim(); if (!s) return null;
  let extra = 0;
  if (UNI[s[s.length - 1]] !== undefined) { extra = UNI[s[s.length - 1]]; s = s.slice(0, -1).trim(); if (!s) return extra; }
  let total = 0;
  for (const p of s.split(" ").filter(Boolean)) {
    if (p.includes("/")) {
      const f = p.split("/");
      if (f.length !== 2 || !NUM.test(f[0]) || !NUM.test(f[1]) || Number(f[1]) === 0) return null;
      total += Number(f[0]) / Number(f[1]);
    } else if (NUM.test(p.replace(",", "."))) total += Number(p.replace(",", "."));
    else return null;
  }
  return total + extra;
}
/** Kitchen-friendly: whole numbers, common fractions, else one decimal. */
export function formatQty(v) {
  if (v <= 0) return "0";
  const whole = Math.floor(v + 1e-9), frac = v - whole;
  const opts = [[0, ""], [0.125, "1/8"], [0.25, "1/4"], [1 / 3, "1/3"], [0.375, "3/8"], [0.5, "1/2"], [0.625, "5/8"], [2 / 3, "2/3"], [0.75, "3/4"], [0.875, "7/8"], [1, ""]];
  let best = opts[0]; for (const o of opts) if (Math.abs(o[0] - frac) < Math.abs(best[0] - frac)) best = o;
  if (Math.abs(best[0] - frac) < 0.02) {
    if (best[0] === 1) return String(whole + 1);
    if (!best[1]) return String(whole);
    return whole === 0 ? best[1] : `${whole} ${best[1]}`;
  }
  return String(Math.round(v * 10) / 10);
}
/** "1 1/2 cups flour" x2 = "3 cups flour"; "2-3 eggs" x2 = "4-6 eggs"; lines without a leading number are unchanged. */
export function scaleLine(line, factor) {
  if (!line || factor <= 0 || Math.abs(factor - 1) < 1e-9) return line;
  const m = QTY.exec(line); if (!m) return line;
  const a = parseQty(m[2]); if (a === null) return line;
  let s = m[1] + formatQty(a * factor);
  if (m[3] !== undefined) { const b = parseQty(m[3]); if (b !== null) s += "-" + formatQty(b * factor); }
  return s + line.slice(m[0].length);
}
/** A line -> { qty, unit, name }. Anything not understood stays in the name. "a pinch of salt" keeps its words. */
export function splitLine(line) {
  line = String(line ?? "").trim();
  const m = QTY.exec(line); if (!m || !m[0].length) return { qty: "", unit: "", name: line };
  const qty = line.slice(0, m[0].length).trim(), rest = line.slice(m[0].length).trim();
  const sp = rest.indexOf(" "); const first = sp < 0 ? [rest] : [rest.slice(0, sp), rest.slice(sp + 1)];
  const w = first[0].replace(/\.+$/, "").toLowerCase();
  if (UNITS.has(w) && first.length > 1) {
    let name = first[1].trim().replace(/^,/, "").trim();
    if (/^of /i.test(name)) name = name.slice(3).trim();
    return { qty, unit: first[0].replace(/\.+$/, ""), name };
  }
  return { qty, unit: "", name: rest };
}
/** Minutes mentioned in a step ("bake for 25 minutes", "simmer 1 hour") - for a one-click timer. 0 = none. */
export function stepMinutes(step) {
  const m = /(\d+)\s*(?:-\s*\d+\s*)?(?:minutes|minute|mins|min)\b/i.exec(step ?? "");
  if (m) { const n = parseInt(m[1], 10); if (n > 0 && n <= 1440) return n; }
  const h = /(\d+)\s*(?:hours|hour|hrs|hr)\b/i.exec(step ?? "");
  if (h) { const n = parseInt(h[1], 10); if (n > 0 && n <= 24) return n * 60; }
  return 0;
}

// ======================================================== records
export function newRecord(prefix, title, extra = {}) {
  const at = new Date().toISOString();
  return { id: uid(prefix), title: String(title ?? "").trim(), created: at, modified: at, ...extra };
}
export const touch = (r) => { r.modified = new Date().toISOString(); return r; };

// ======================================================== shopping lists
export const newList = (title, store = "") => newRecord("list", title || "Shopping", { store, notes: "", isTemplate: false, templateId: "", entries: [] });
export const display = (e) => (blank(e.qty) ? "" : e.qty.trim() + " ") + (blank(e.unit) ? "" : e.unit.trim() + " ") + String(e.label ?? "").trim();
export const catOf = (e) => (blank(e.category) ? "Other" : e.category.trim());
export function addEntry(list, label, qty = "", u = "", category = "") {
  const e = { id: uid("e"), label: String(label ?? "").trim(), qty: qty ?? "", unit: u ?? "", category: String(category ?? "").trim(), notes: "", done: false,
    sortOrder: list.entries.length ? Math.max(...list.entries.map((x) => x.sortOrder)) + 1 : 0, sourceRecipe: "", sourceIngredient: "" };
  list.entries.push(e); return e;
}
export const ordered = (list) => [...list.entries].sort((a, b) => a.sortOrder - b.sortOrder);
/** Groups by category (blank = "Other") in list order. */
export function byCategory(list) {
  const groups = new Map();
  for (const e of ordered(list)) { const c = catOf(e); if (!groups.has(c)) groups.set(c, []); groups.get(c).push(e); }
  return [...groups].map(([category, items]) => ({ category, items }));
}
/** Up (-1) / down (+1) among the items of the same category - the window shows lists grouped. */
export function moveInGroup(list, id, dir) {
  const e = list.entries.find((x) => x.id === id); if (!e) return false;
  const o = ordered(list), group = o.filter((x) => catOf(x) === catOf(e));
  const i = group.findIndex((x) => x.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= group.length) return false;
  o.forEach((x, k) => (x.sortOrder = k));
  [group[i].sortOrder, group[j].sortOrder] = [group[j].sortOrder, group[i].sortOrder];
  return true;
}
/** A fresh, unticked copy of a list or template. The source list is untouched. */
export function newInstance(list, title) {
  const n = newList(title, list.store); n.notes = list.notes; n.templateId = list.id;
  for (const e of ordered(list)) { const c = addEntry(n, e.label, e.qty, e.unit, e.category); c.notes = e.notes; c.sourceRecipe = e.sourceRecipe; c.sourceIngredient = e.sourceIngredient; }
  return n;
}

/** The list's groups in a store's walking order (categories the store doesn't know go last, in list order). */
export function byAisle(list, aisles) {
  const groups = byCategory(list);
  if (!aisles || !aisles.length) return groups;
  const rank = (c) => { const i = aisles.findIndex((a) => a.trim().toLowerCase() === c.toLowerCase()); return i < 0 ? 1000 : i; };
  return groups.map((g, i) => [g, i]).sort((a, b) => rank(a[0].category) - rank(b[0].category) || a[1] - b[1]).map((x) => x[0]);
}
/** Moves a category one place in a store's order (learning the list's categories it didn't know yet). */
export function moveAisle(aisles, listCategories, category, dir) {
  for (const c of listCategories) if (!aisles.some((a) => a.toLowerCase() === c.toLowerCase())) aisles.push(c);
  const i = aisles.findIndex((a) => a.toLowerCase() === category.toLowerCase()), j = i + dir;
  if (i < 0 || j < 0 || j >= aisles.length) return aisles;
  [aisles[i], aisles[j]] = [aisles[j], aisles[i]];
  return aisles;
}
export const storeKey = (store) => String(store ?? "").trim().toLowerCase().replace(/\s+/g, "-") || "any";

// ---- pantry
export const pantryFind = (pantry, label) => { const k = key(label); return pantry.items.find((i) => key(i.label) === k); };
export const pantryHas = (pantry, label) => pantryFind(pantry, label)?.have === true;
export function pantryAdd(pantry, label, category = "", staple = false) {
  const f = pantryFind(pantry, label); if (f) { f.have = true; return f; }
  const i = { id: uid("p"), label: String(label ?? "").trim(), category, have: true, staple }; pantry.items.push(i); return i;
}
export const lowStaples = (pantry) => pantry.items.filter((i) => i.staple && !i.have);
/** Run-out staples onto a list (once). Returns how many were added. */
export function addLowTo(pantry, list) {
  let n = 0;
  for (const i of lowStaples(pantry)) {
    if (list.entries.some((e) => !e.done && key(e.label) === key(i.label))) continue;
    addEntry(list, i.label, "", "", i.category).notes = "staple"; n++;
  }
  return n;
}
/** Ticked items were bought: the pantry has them again. */
export function restock(pantry, list) {
  let n = 0;
  for (const e of list.entries.filter((x) => x.done)) { const p = pantryFind(pantry, e.label); if (p && !p.have) { p.have = true; n++; } }
  return n;
}

// ---- what you usually buy, learned from your own lists
const GUESSES = [
  ["Fruit & veg", ["apple", "banana", "orange", "lemon", "lime", "grape", "pear", "berry", "strawberr", "blueberr", "tomato", "potato", "onion", "garlic", "carrot", "lettuce", "spinach", "cucumber", "pepper", "broccoli", "mushroom", "avocado", "celery", "courgette", "zucchini", "kale", "herb", "parsley", "basil", "coriander", "ginger", "salad", "leek", "cabbage", "melon", "peach", "plum"]],
  ["Dairy", ["milk", "cheese", "butter", "yogurt", "yoghurt", "cream", "egg", "cheddar", "mozzarella", "parmesan", "feta"]],
  ["Bakery", ["bread", "loaf", "roll", "bagel", "croissant", "bun", "tortilla", "wrap", "pitta", "pita", "muffin", "cake"]],
  ["Meat & fish", ["chicken", "beef", "pork", "lamb", "mince", "bacon", "sausage", "ham", "turkey", "fish", "salmon", "tuna", "cod", "prawn", "shrimp", "steak"]],
  ["Cupboard", ["rice", "pasta", "flour", "sugar", "oil", "vinegar", "salt", "spice", "sauce", "stock", "tin", "can", "bean", "lentil", "cereal", "oat", "honey", "jam", "peanut", "noodle", "chickpea", "soup", "ketchup", "mustard", "mayo"]],
  ["Frozen", ["frozen", "ice cream", "peas", "chips", "pizza"]],
  ["Drinks", ["juice", "coffee", "tea", "water", "soda", "cola", "beer", "wine", "lemonade"]],
  ["Snacks", ["crisp", "chocolate", "biscuit", "cookie", "sweet", "candy", "popcorn", "nuts", "cracker"]],
  ["Household", ["soap", "detergent", "toilet", "tissue", "bin bag", "foil", "cling", "sponge", "bleach", "washing", "kitchen roll", "paper towel", "battery", "batteries", "bulb", "candle"]],
  ["Health & beauty", ["shampoo", "toothpaste", "toothbrush", "deodorant", "plaster", "paracetamol", "vitamin", "razor", "lotion", "sunscreen"]],
];
export const CATEGORIES = GUESSES.map((g) => g[0]).concat("Other");
/** A category guess from common words, else "". The longest matching word wins ("kitchen roll" isn't bread). */
export function guessCategory(label) {
  const l = " " + String(label ?? "").toLowerCase() + " ";
  let best = "", len = 0;
  for (const [cat, words] of GUESSES) for (const w of words) if (w.length > len && l.includes(" " + w)) { best = cat; len = w.length; }
  return best;
}
export function brainFrom(lists, pantry) {
  const seen = new Map();
  for (const l of [...lists].sort((a, b) => String(a.modified).localeCompare(String(b.modified))))
    for (const e of l.entries) {
      if (blank(e.label)) continue;
      const k = key(e.label); if (!seen.has(k)) seen.set(k, { label: e.label.trim(), category: "", unit: "", count: 0 });
      const s = seen.get(k); s.count++;
      if (!blank(e.category)) s.category = e.category.trim();
      if (!blank(e.unit)) s.unit = e.unit.trim();
    }
  if (pantry) for (const p of pantry.items) { const k = key(p.label); if (!seen.has(k)) seen.set(k, { label: p.label, category: p.category || "", unit: "", count: 1 }); }
  return {
    known: seen.size,
    /** Up to `max` past items starting with what's typed (any word may match), most-bought first. */
    suggest(typed, max = 5) {
      const q = String(typed ?? "").trim().toLowerCase(); if (!q) return [];
      return [...seen.values()]
        .filter((s) => { const l = s.label.toLowerCase(); return l.startsWith(q) || l.split(" ").some((w) => w.startsWith(q)); })
        .filter((s) => s.label.toLowerCase() !== q)
        .sort((a, b) => (b.label.toLowerCase().startsWith(q) - a.label.toLowerCase().startsWith(q)) || b.count - a.count || a.label.localeCompare(b.label))
        .slice(0, max).map(({ label, category, unit }) => ({ label, category, unit }));
    },
    /** The category used last time for this item, else a guess. */
    category(label) { const s = seen.get(key(label)); return s && s.category ? s.category : guessCategory(label); },
  };
}

// ======================================================== recipes
export const newRecipe = (title) => newRecord("recipe", title || "New recipe", { servings: 4, prepMinutes: 0, cookMinutes: 0, ingredients: [], steps: [], notes: "", tags: [] });
/** Replaces the ingredients from text (one per line); lines that didn't change keep their id (and their links). */
export function setIngredients(recipe, text) {
  const lines = String(text ?? "").replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
  const old = [...recipe.ingredients]; const next = [];
  for (const l of lines) {
    const i = old.findIndex((o) => o.text === l);
    if (i >= 0) next.push(old.splice(i, 1)[0]); else next.push({ id: uid("i"), text: l });
  }
  recipe.ingredients = next;
}
export const setSteps = (recipe, text) => { recipe.steps = String(text ?? "").replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean); };
/** Chosen ingredients (scaled) onto a list, remembering where they came from; never twice from the same recipe. */
export function addRecipeToList(recipe, ingredientIds, factor, list, brain) {
  let n = 0; const want = new Set(ingredientIds);
  for (const ing of recipe.ingredients.filter((i) => want.has(i.id))) {
    if (list.entries.some((e) => e.sourceRecipe === recipe.id && e.sourceIngredient === ing.id)) continue;
    const { qty, unit: u, name } = splitLine(scaleLine(ing.text, factor));
    const label = blank(name) ? ing.text : name;
    const e = addEntry(list, label, qty, u, brain ? brain.category(label) : guessCategory(label));
    e.sourceRecipe = recipe.id; e.sourceIngredient = ing.id; e.notes = "for " + recipe.title; n++;
  }
  return n;
}

// ======================================================== meal planner
export const MEALS = ["breakfast", "lunch", "dinner"];
/** Puts a recipe (or a plain note) on a day and meal, replacing what was there. */
export function putMeal(plan, date, meal, recipe, servings = 0, note = "") {
  plan.slots = plan.slots.filter((s) => !(s.date === date && s.meal === meal));
  const s = { id: uid("ms"), date, meal, recipeId: recipe?.id ?? "", note, servings: servings > 0 ? servings : Math.max(1, recipe?.servings ?? 1) };
  plan.slots.push(s); return s;
}
export const mealAt = (plan, date, meal) => plan.slots.find((s) => s.date === date && s.meal === meal);
function sumQty(qtys) {
  if (!qtys.length) return "";
  let total = 0; const odd = [];
  for (const q of qtys) { const v = parseQty(q); if (v !== null) total += v; else odd.push(q); }
  const parts = []; if (total > 0) parts.push(formatQty(total)); parts.push(...odd);
  return parts.join(" + ");
}
/** Every ingredient of every planned recipe, scaled to the planned servings, the same thing combined:
 *  "2 onions" + "1 onion, chopped" -> "3 onions"; different units stay separate; "salt to taste" appears once.
 *  unit is shown as first written ("tins"); unitKey is the folded form used for matching ("tin"). */
export function mealShopping(plan, recipes) {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const acc = [];
  const slots = [...plan.slots].sort((a, b) => a.date.localeCompare(b.date) || MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal));
  for (const s of slots) {
    const r = byId.get(s.recipeId); if (!r) continue;
    const f = Math.max(1, s.servings) / Math.max(1, r.servings);
    for (const ing of r.ingredients) {
      let { qty, unit: u, name } = splitLine(scaleLine(ing.text, f));
      if (blank(name)) name = ing.text;
      const k = key(name), un = unit(u);
      let a = acc.find((x) => x.key === k && x.unit === un);
      if (!a) { a = { key: k, unit: un, shown: u, name: cleanName(name), qtys: [], recipes: [] }; acc.push(a); }
      if (!blank(qty)) a.qtys.push(qty.trim());
      if (!a.recipes.includes(r.title)) a.recipes.push(r.title);
    }
  }
  return acc.map((a) => ({ key: a.key, unitKey: a.unit, unit: a.shown || a.unit, name: a.name, recipes: a.recipes, qty: sumQty(a.qtys) }));
}
/** The week's shopping onto a list. Pantry items you HAVE are skipped; running it again updates the lines it added
 *  before instead of doubling them; lines you added yourself are never touched. */
export function addMealShopping(plan, weekId, recipes, list, pantry, brain) {
  let added = 0, updated = 0, skipped = 0; const src = "meals:" + weekId;
  for (const line of mealShopping(plan, recipes)) {
    if (pantry && pantryHas(pantry, line.name)) { skipped++; continue; }
    const tag = line.key + "|" + line.unitKey, note = "for " + line.recipes.join(", ");
    let e = list.entries.find((x) => x.sourceRecipe === src && x.sourceIngredient === tag);
    if (e) { if (e.qty !== line.qty || e.notes !== note) { e.qty = line.qty; e.notes = note; updated++; } continue; }
    e = addEntry(list, line.name, line.qty, line.unit, brain ? brain.category(line.name) : guessCategory(line.name));
    e.sourceRecipe = src; e.sourceIngredient = tag; e.notes = note; added++;
  }
  return { added, updated, skipped };
}

// ======================================================== chores
export const MEMBER_COLOURS = ["#e0795a", "#5a9be0", "#6cbf7a", "#c98ae0", "#e0b84a", "#4ac0c0"];
export const newChart = (title) => newRecord("chart", title || "Chores", { members: [], chores: [], done: [] });
export function addMember(chart, name, color) {
  const m = { id: uid("m"), name: String(name ?? "").trim(), color: color || MEMBER_COLOURS[chart.members.length % MEMBER_COLOURS.length] };
  chart.members.push(m); return m;
}
/** days: 0 = Monday ... 6 = Sunday. firstWeek: any day in the first week it runs. */
export function addChore(chart, name, memberId, days, firstWeek, everyWeeks = 1, rotation = []) {
  const c = { id: uid("c"), name: String(name ?? "").trim(), memberId: memberId || "", everyWeeks: Math.max(1, everyWeeks | 0), startDate: weekStart(firstWeek),
    days: [...new Set(days.filter((d) => d >= 0 && d <= 6))].sort((a, b) => a - b), rotation: rotation.filter(Boolean), archived: false };
  chart.chores.push(c); return c;
}
/** Who does a chore in its n-th week since it started: a rotation takes turns (one turn per run), else memberId. */
export function memberFor(chore, weeksSinceStart) {
  const rot = (chore.rotation || []).filter(Boolean);
  if (!rot.length) return chore.memberId;
  const run = Math.floor(Math.max(0, weeksSinceStart) / Math.max(1, chore.everyWeeks));
  return rot[run % rot.length];
}
export const choreKey = (choreId, date) => choreId + "@" + date;
/** Every chore due in the week starting `anyDay`'s Monday: one occurrence per chore per chosen day. */
export function choreWeek(chart, anyDay) {
  const ws = weekStart(anyDay), doneKeys = new Set(chart.done.map((x) => x.key)), list = [];
  for (const c of chart.chores.filter((x) => !x.archived)) {
    const weeks = Math.round(daysBetween(weekStart(c.startDate || ws), ws) / 7);
    if (weeks < 0 || weeks % Math.max(1, c.everyWeeks) !== 0) continue;
    const who = memberFor(c, weeks);
    for (const d of new Set(c.days)) {
      const date = addDays(ws, d), k = choreKey(c.id, date);
      list.push({ chore: c, date, key: k, done: doneKeys.has(k), memberId: who });
    }
  }
  return list.sort((a, b) => a.date.localeCompare(b.date) || a.chore.name.localeCompare(b.chore.name));
}
/** Tick / untick. History keeps the chore's name and who it was for at the time. Returns true when now ticked. */
export function toggleChore(chart, occ, now = new Date()) {
  const before = chart.done.length;
  chart.done = chart.done.filter((x) => x.key !== occ.key);
  if (chart.done.length < before) return false;
  chart.done.push({ key: occ.key, choreId: occ.chore.id, date: occ.date, memberId: occ.memberId ?? occ.chore.memberId, choreName: occ.chore.name, at: now.toISOString() });
  return true;
}
/** The week's score per person ("" = anyone). */
export function choreSummary(chart, anyDay) {
  const by = new Map();
  for (const o of choreWeek(chart, anyDay)) { const k = o.memberId || ""; if (!by.has(k)) by.set(k, { memberId: k, done: 0, due: 0 }); const s = by.get(k); s.due++; if (o.done) s.done++; }
  return [...by.values()].sort((a, b) => b.due - a.due);
}
/** Days in a row (ending today, or yesterday if today isn't finished) where every chore due was ticked.
 *  Days with nothing due don't break it. Looks back a year at most. */
export function choreStreak(chart, todayStr) {
  const weeks = new Map();
  const day = (d) => { const w = weekStart(d); if (!weeks.has(w)) weeks.set(w, choreWeek(chart, w)); return weeks.get(w).filter((o) => o.date === d); };
  const t = day(todayStr); let d = t.length && t.every((o) => o.done) ? todayStr : addDays(todayStr, -1);
  let n = 0;
  for (let k = 0; k < 366; k++, d = addDays(d, -1)) {
    const due = day(d); if (!due.length) continue;
    if (due.every((o) => o.done)) n++; else break;
  }
  return n;
}

// ======================================================== calendar
export const COLOURS = [["", "No colour", "#9aa0ad"], ["work", "Work", "#4f86d9"], ["family", "Family", "#e07a4f"], ["health", "Health", "#4fae6a"],
  ["fun", "Fun", "#a865d6"], ["bills", "Bills", "#d4a20f"], ["school", "School", "#2fa8a8"]];
export const colourHex = (id) => (COLOURS.find((c) => c[0] === (id || "")) || COLOURS[0])[2];
export const REPEATS = ["none", "daily", "weekly", "monthly", "yearly"];
export const newEvent = (title, date, time = "") => newRecord("ev", title, { date, time, endDate: "", repeat: "none", notes: "", color: "", remind: -1, uidRef: "" });
/** How many extra days each occurrence lasts (0 = one day; at most 60). */
export const spanDays = (e) => (!e.endDate || !e.date ? 0 : Math.max(0, Math.min(60, daysBetween(e.date, e.endDate))));
/** True on the first day of an occurrence. Monthly on the 31st skips short months; yearly 29 Feb only in leap years. */
export function startsOn(e, day) {
  if (!e.date || day < e.date) return false;
  const s = new Date(P(e.date)), t = new Date(P(day));
  switch (e.repeat) {
    case "daily": return true;
    case "weekly": return daysBetween(e.date, day) % 7 === 0;
    case "monthly": return t.getUTCDate() === s.getUTCDate();
    case "yearly": return t.getUTCDate() === s.getUTCDate() && t.getUTCMonth() === s.getUTCMonth();
    default: return day === e.date;
  }
}
/** True on every day an occurrence covers. */
export function occursOn(e, day) { for (let k = 0, n = spanDays(e); k <= n; k++) if (startsOn(e, addDays(day, -k))) return true; return false; }
export const eventsOn = (events, day) => events.filter((e) => occursOn(e, day)).sort((a, b) => (a.time || "").localeCompare(b.time || "") || a.title.localeCompare(b.title));
/** The local time a reminder rings for the occurrence starting on `day` (all-day events: before 9:00). null = none. */
export function reminderAt(e, day) {
  if (e.remind == null || e.remind < 0) return null;
  const [y, m, d] = day.split("-").map(Number), [hh, mm] = (e.time || "09:00").split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm - e.remind);
}
/** Reminders that should ring now: occurrences in the last day whose ring time has passed and that haven't rung yet. */
export function dueReminders(events, now, rung) {
  const out = [], t = today(now);
  for (const e of events) for (const day of [addDays(t, -1), t, addDays(t, 1)]) {
    if (!startsOn(e, day)) continue;
    const at = reminderAt(e, day); if (!at) continue;
    const k = e.id + "@" + day;
    if (at <= now && now - at < DAY && !rung[k]) out.push({ event: e, day, key: k });
  }
  return out;
}

const icsText = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r/g, "").replace(/\n/g, "\\n");
/** iCalendar with all-day or timed local events; repeats become RRULEs. */
export function toIcs(events) {
  let s = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Ignis27//Real World Terminal//EN\r\n";
  for (const e of events.filter((x) => x.date)) {
    const d = e.date.replace(/-/g, "");
    s += `BEGIN:VEVENT\r\nUID:${e.uidRef ? e.uidRef.replace(/^ics:/, "") : e.id + "@real-world-terminal"}\r\nSUMMARY:${icsText(e.title)}\r\n`;
    s += e.time ? `DTSTART:${d}T${e.time.replace(":", "")}00\r\n` : `DTSTART;VALUE=DATE:${d}\r\n`;
    if (spanDays(e) > 0) s += e.time ? `DTEND:${e.endDate.replace(/-/g, "")}T${e.time.replace(":", "")}00\r\n` : `DTEND;VALUE=DATE:${addDays(e.endDate, 1).replace(/-/g, "")}\r\n`;
    if (e.repeat !== "none" && REPEATS.includes(e.repeat)) s += `RRULE:FREQ=${e.repeat.toUpperCase()}\r\n`;
    if (e.notes) s += `DESCRIPTION:${icsText(e.notes)}\r\n`;
    s += "END:VEVENT\r\n";
  }
  return s + "END:VCALENDAR\r\n";
}
const unescapeIcs = (s) => s.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
function icsWhen(head, v) {
  v = v.trim(); const H = head.toUpperCase();
  const dateOnly = (H.includes("VALUE=DATE") && !H.includes("VALUE=DATE-TIME")) || v.length === 8;
  if (dateOnly) { const m = /^(\d{4})(\d{2})(\d{2})/.exec(v); return m ? { date: `${m[1]}-${m[2]}-${m[3]}`, time: "", dateOnly } : null; }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/.exec(v); if (!m) return null;
  if (m[7]) { const t = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))); return { date: today(t), time: `${pad(t.getHours())}:${pad(t.getMinutes())}`, dateOnly, local: t }; }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, dateOnly, sec: +(m[6] || 0) };
}
/** Events in an .ics file: SUMMARY, DTSTART/DTEND (all-day or timed, UTC becomes local), weekly/monthly/yearly RRULEs
 *  (other rules import as one event), DESCRIPTION, UID (kept, so importing the same file twice doesn't double up). */
export function parseIcs(text) {
  const lines = [];
  for (const raw of String(text ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n")) {
    if ((raw.startsWith(" ") || raw.startsWith("\t")) && lines.length) lines[lines.length - 1] += raw.slice(1); else lines.push(raw);
  }
  const out = []; let cur = null, start = null, end = null;
  for (const l of lines) {
    if (l === "BEGIN:VEVENT") { cur = newEvent("", ""); start = end = null; continue; }
    if (!cur) continue;
    if (l === "END:VEVENT") {
      if (start && cur.title) {
        cur.date = start.date; cur.time = start.dateOnly ? "" : start.time;
        if (end) {
          const last = end.dateOnly ? addDays(end.date, -1) : (end.time === "00:00" && !end.sec ? addDays(end.date, -1) : end.date);
          if (last > cur.date) cur.endDate = last;
        }
        out.push(cur);
      }
      cur = null; continue;
    }
    const colon = l.indexOf(":"); if (colon <= 0) continue;
    const head = l.slice(0, colon), value = l.slice(colon + 1), name = head.split(";")[0].toUpperCase();
    if (name === "SUMMARY") cur.title = unescapeIcs(value).trim();
    else if (name === "DESCRIPTION") cur.notes = unescapeIcs(value).trim();
    else if (name === "UID") cur.uidRef = "ics:" + value.trim();
    else if (name === "DTSTART") start = icsWhen(head, value);
    else if (name === "DTEND") end = icsWhen(head, value);
    else if (name === "RRULE") {
      const m = /FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/i.exec(value);
      if (m && !/INTERVAL=([2-9]|\d\d)/i.test(value)) cur.repeat = m[1].toLowerCase();
    }
  }
  return out;
}

// ======================================================== timers + focus
export function addTimer(timers, name, seconds, repeat = false, kind = "") {
  const s = Math.max(1, Math.round(seconds));
  const t = { id: uid("t"), name: blank(name) ? "Timer" : name.trim(), duration: s, remaining: s, state: "idle", end: 0, repeat, kind };
  timers.push(t); return t;
}
export function startTimer(t, now = Date.now()) { if (t.state === "running") return; if (t.state === "done" || t.remaining <= 0) t.remaining = t.duration; t.end = now + t.remaining * 1000; t.state = "running"; }
export function pauseTimer(t, now = Date.now()) { if (t.state !== "running") return; t.remaining = Math.max(0, Math.ceil((t.end - now) / 1000)); t.state = "paused"; }
export function resetTimer(t) { t.state = "idle"; t.remaining = t.duration; t.end = 0; }
export const remaining = (t, now = Date.now()) => (t.state === "running" ? Math.max(0, Math.ceil((t.end - now) / 1000)) : t.state === "done" ? 0 : t.remaining);
/** Timers that ran out since the last tick (each fires once; repeating ones start again). */
export function tickTimers(timers, now = Date.now()) {
  const fired = [];
  for (const t of timers.filter((x) => x.state === "running" && x.end <= now)) {
    fired.push(t);
    if (t.repeat) { t.remaining = t.duration; t.end = now + t.duration * 1000; } else { t.state = "done"; t.remaining = 0; }
  }
  return fired;
}
export const clock = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`);

export const newFocus = () => ({ workMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoNext: true, cycle: 0, days: [] });
/** A finished work session: logged for that day; returns the break that should follow. */
export function focusFinished(f, day, minutes) {
  let d = f.days.find((x) => x.date === day); if (!d) { d = { date: day, sessions: 0, minutes: 0 }; f.days.push(d); }
  d.sessions++; d.minutes += Math.max(0, minutes);
  if (f.days.length > 400) f.days.splice(0, f.days.length - 400);
  f.cycle++;
  const isLong = f.longEvery > 0 && f.cycle >= f.longEvery; if (isLong) f.cycle = 0;
  return { minutes: isLong ? f.longMin : f.shortMin, isLong };
}
export const focusDay = (f, day) => f.days.find((x) => x.date === day) || { date: day, sessions: 0, minutes: 0 };
/** Days in a row with at least one session, ending today (or yesterday if today has none yet). */
export function focusStreak(f, todayStr) {
  const have = new Set(f.days.filter((x) => x.sessions > 0).map((x) => x.date));
  let d = have.has(todayStr) ? todayStr : addDays(todayStr, -1), n = 0;
  while (have.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

// ======================================================== notes
const CHECK = /^(\s*)(?:[-*]\s*)?\[( |x|X)\]\s?(.*)$/, BULLET = /^\s*[-*•]\s+(.+)$/;
const noteLines = (t) => String(t ?? "").replace(/\r/g, "").split("\n");
export function isCheck(line) { const m = CHECK.exec(line ?? ""); return m ? { done: m[2] !== " ", text: m[3] } : null; }
/** Ticks / unticks the checklist item on line `index` (0-based); other lines untouched. */
export function toggleCheck(text, index) {
  const lines = noteLines(text); if (index < 0 || index >= lines.length) return text;
  const l = lines[index], m = CHECK.exec(l); if (!m) return text;
  const at = l.indexOf("[", m[1].length) + 1;
  lines[index] = l.slice(0, at) + (m[2] === " " ? "x" : " ") + l.slice(at + 1);
  return lines.join("\n");
}
/** Unticked checklist items, or (if the note has no checklist) its bullet lines - what "send to a list" sends. */
export function openItems(text) {
  const lines = noteLines(text), checks = lines.map(isCheck);
  if (checks.some(Boolean)) return checks.filter((c) => c && !c.done).map((c) => c.text.trim()).filter(Boolean);
  return lines.map((l) => BULLET.exec(l)).filter(Boolean).map((m) => m[1].trim()).filter(Boolean);
}
export function checkProgress(text) { let done = 0, all = 0; for (const l of noteLines(text)) { const c = isCheck(l); if (c) { all++; if (c.done) done++; } } return { done, all }; }
/** One note line as safe HTML for the read view: "# heading", **bold**, _italic_, bullets. */
export function noteHtml(line) {
  let s = esc(line);
  const h = /^\s*#{1,3}\s+(.*)$/.exec(s); if (h) return `<strong class="note-h">${h[1]}</strong>`;
  s = s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(?<![\w*])_(.+?)_(?!\w)/g, "<i>$1</i>").replace(/^\s*[-*]\s+/, "•&nbsp; ");
  return s;
}

// ======================================================== calculator
/** + - * / % ^ and brackets, decimals, unary minus; also × ÷ and a comma decimal. -> { value } or { error }. */
export function calc(expr) {
  const s = String(expr ?? "").replace(/×/g, "*").replace(/÷/g, "/").replace(/,/g, ".").replace(/\s/g, "");
  if (!s) return { error: "Type a sum, like 12*3+4" };
  let i = 0, pct = false;   // pct: the last term was a bare "N%", so "+ 10%" means "plus ten percent of it"
  const startsAtom = (c) => c !== undefined && /[\d.(]/.test(c);
  const atom = () => {
    if (s[i] === "(") { i++; const v = sum(); if (s[i] !== ")") throw new Error("A bracket isn't closed"); i++; return v; }
    const st = i; while (i < s.length && /[\d.]/.test(s[i])) i++;
    if (st < i && /[eE]/.test(s[i]) && /^[+-]?\d/.test(s.slice(i + 1))) { i++; if (/[+-]/.test(s[i])) i++; while (/\d/.test(s[i] ?? "")) i++; }   // 1e3
    if (st === i) throw new Error(i < s.length ? `Unexpected '${s[i]}'` : "The sum ends too early");
    const v = Number(s.slice(st, i)); if (Number.isNaN(v)) throw new Error(`'${s.slice(st, i)}' isn't a number`); return v;
  };
  const unary = () => (s[i] === "-" ? (i++, -unary()) : s[i] === "+" ? (i++, unary()) : atom());
  // "10%" (a % with no number after it) is a percentage; "7 % 3" is the remainder
  const postfix = () => { let v = unary(); while (s[i] === "%" && !startsAtom(s[i + 1])) { i++; v /= 100; pct = true; } return v; };
  const power = () => { const b = postfix(); if (s[i] === "^") { i++; return Math.pow(b, power()); } return b; };
  const term = () => {
    pct = false;
    let v = power(), only = true;
    while ("*/%".includes(s[i]) && i < s.length) { only = false; const op = s[i++], r = power(); v = op === "*" ? v * r : op === "/" ? v / r : v % r; }
    pct = pct && only;
    return v;
  };
  const sum = () => {
    let v = term();
    while ((s[i] === "+" || s[i] === "-") && i < s.length) { const op = s[i++], r = term(), part = pct ? v * r : r; v = op === "+" ? v + part : v - part; }
    return v;
  };
  try {
    const value = sum();
    if (i !== s.length) return { error: `I don't understand '${s.slice(i)}'` };
    if (!Number.isFinite(value)) return { error: "That can't be worked out (dividing by zero?)" };
    return { value };
  } catch (e) { return { error: e.message }; }
}
export const formatNumber = (v) => (Math.abs(v - Math.round(v)) < 1e-9 && Math.abs(v) < 1e15 ? String(Math.round(v)) : String(Number(v.toFixed(10))));

// ======================================================== quick add (Ctrl+K)
const DAYS_LC = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const MONTHS_LC = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DUR = /\b(\d+(?:[.,]\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|seconds)\b/i;
const CLOCK = /\b(?:at\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b|\b(?:at\s+)?(\d{1,2})[:.](\d{2})\b/i;
const AMOUNT = /^(.*?)\s+(?:x\s*)?(\d+(?:[.,]\d+)?)\s*([a-zA-Z]{1,6})?$/;
function hasDay(low, now) {
  const t = today(now);
  if (/\btoday\b|\btonight\b/.test(low)) return t;
  if (/\btomorrow\b/.test(low)) return addDays(t, 1);
  for (let i = 0; i < 7; i++) {
    const full = DAYS_LC[i], sh = full.slice(0, 3);
    if (new RegExp(`\\b(${full}|${sh})\\b`).test(low)) {
      let add = (i - dow(t) + 7) % 7;
      if (add === 0 && new RegExp(`\\bnext\\s+(${full}|${sh})\\b`).test(low)) add = 7;
      return addDays(t, add);
    }
  }
  const m = /\b(\d{1,2})\s*(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b/.exec(low);
  if (m) {
    const dd = parseInt(m[1] ?? m[4], 10), mo = MONTHS_LC.indexOf(m[2] ?? m[3]) + 1;
    for (let y = now.getFullYear(); y <= now.getFullYear() + 1; y++)
      if (dd >= 1 && dd <= daysInMonth(y, mo)) { const c = `${y}-${pad(mo)}-${pad(dd)}`; if (c >= t) return c; }
  }
  return null;
}
const stripDay = (s) => s.replace(/\b(today|tonight|tomorrow)\b/gi, " ")
  .replace(/\b(next\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)\b/gi, " ")
  .replace(/\b(on\s+)?(\d{1,2}\s*(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(st|nd|rd|th)?)\b/gi, " ");
export function quickGrocery(s) {
  const m = AMOUNT.exec(s);
  if (m && m[1].trim()) return { kind: "grocery", title: m[1].trim(), qty: m[2], unit: m[3] || "" };
  const { qty, unit: u, name } = splitLine(s);
  return { kind: "grocery", title: blank(name) ? s : name, qty, unit: u };
}
/** Whether "1/2" means 1 February (day first) or 2 January: day first everywhere but the US-style locales. */
const dayFirstDefault = () => { try { return !/^(en-US|en-PH|es-US|en-CA)\b/i.test(Intl.DateTimeFormat().resolvedOptions().locale); } catch { return true; } };
const REPEAT_WORDS = /\b(?:every\s*(day|week|month|year)|(daily|weekly|monthly|yearly|annually))\b/i;
const REPEAT_OF = { day: "daily", daily: "daily", week: "weekly", weekly: "weekly", month: "monthly", monthly: "monthly", year: "yearly", yearly: "yearly", annually: "yearly" };
const NUM_DATE = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/;
const NTH = /\b(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b/i;
const BARE_AT = /\bat\s+(\d{1,2})\b(?![:.\/]|\s*(?:am|pm|h|hrs?|hours?|m|mins?|minutes?|s|secs?|seconds?)\b)/i;
const WEEKDAY = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b/gi;
const REMIND = /^(?:remind me|reminder)\s*(?:to|about|that|:)?\s+/i;

/** The first date on or after today with this day (and month, if given) that exists. */
function nextDate(now, dd, mo = 0, year = 0) {
  const t = today(now);
  const ok = (y, m) => m >= 1 && m <= 12 && dd >= 1 && dd <= daysInMonth(y, m);
  if (year) return ok(year, mo) ? `${year}-${pad(mo)}-${pad(dd)}` : null;
  // a month given: this year or next; no month: this month or one of the next few (the 31st skips short months)
  const tries = mo ? [[now.getFullYear(), mo], [now.getFullYear() + 1, mo]]
    : [0, 1, 2, 3].map((k) => { const m0 = now.getMonth() + k; return [now.getFullYear() + Math.floor(m0 / 12), (m0 % 12) + 1]; });
  for (const [y, m] of tries) if (ok(y, m)) { const c = `${y}-${pad(m)}-${pad(dd)}`; if (c >= t) return c; }
  return null;
}

/** One line typed in the Run box. "buy ..." / "+..." = shopping, "note: ..." = note, "timer ..." = timer; otherwise a
 *  duration means a timer and a day or clock time means an event. "remind me to ..." sets a reminder; "every week",
 *  "daily", "mon wed fri" make it repeat; "25/12" and "the 1st" are dates. Plain words -> kind "none" (just search).
 *  opts.dayFirst: read "1/2" as 1 February (default: from the browser's locale). */
export function quickParse(input, now = new Date(), opts = {}) {
  let s = String(input ?? "").trim();
  const none = { kind: "none", title: s };
  if (!s) return none;
  let low = s.toLowerCase();
  if (low.startsWith("note:") || low.startsWith("n:")) return { kind: "note", title: s.slice(s.indexOf(":") + 1).trim() };
  if (low.startsWith("buy ") || low.startsWith("+")) return quickGrocery(s.slice(low.startsWith("+") ? 1 : 4).trim());
  let remind = -1;
  const rm = REMIND.exec(s);
  if (rm && s.length > rm[0].length) { s = s.slice(rm[0].length); low = s.toLowerCase(); remind = 0; }
  const forced = low.startsWith("timer"), dm = DUR.exec(s);
  if (forced || (dm && !hasDay(low, now) && !/\bevery\b|\bdaily\b|\bweekly\b/.test(low))) {
    let secs = 0, rest = forced ? s.slice(5).trim() : s;
    if (dm) {
      const v = Number(dm[1].replace(",", ".")), u = dm[2].toLowerCase();
      secs = Math.round(u.startsWith("h") ? v * 3600 : u.startsWith("s") ? v : v * 60);
      rest = rest.replace(DUR, " ").trim();
    } else if (forced) {
      const bare = /^(\d+(?:[.,]\d+)?)\b/.exec(rest);
      if (bare) { secs = Math.round(Number(bare[1].replace(",", ".")) * 60); rest = rest.slice(bare[0].length).trim(); }
    }
    // "pick up kids in 20 minutes", "in 10 min to stretch", "tea for 4 min"
    rest = rest.replace(/\s+/g, " ").replace(/^(?:in|after|for|of)\s+/i, "").replace(/\s+(?:in|after|for|timer)$/i, "").replace(/^to\s+/i, "").trim();
    if (secs > 0 && secs <= 86400) return { kind: "timer", seconds: secs, title: rest };
    if (forced) return none;
  }
  // repeats
  let repeat = "none", text = s;
  const rp = REPEAT_WORDS.exec(text);
  if (rp) { repeat = REPEAT_OF[(rp[1] || rp[2]).toLowerCase()]; text = text.replace(REPEAT_WORDS, " "); }
  if (/\bevery\s+(?:other\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)/i.test(text)) { repeat = "weekly"; text = text.replace(/\bevery\s+/i, " "); }
  // dates: several weekdays, 25/12, "the 1st", or the usual words
  const t = today(now);
  const wd = [...new Set([...text.matchAll(WEEKDAY)].map((m) => DAYS_LC.findIndex((d) => d.startsWith(m[1].toLowerCase().slice(0, 3)))))];
  let dates = [];
  if (wd.length > 1) {
    dates = wd.map((i) => addDays(t, (i - dow(t) + 7) % 7)).sort();
    if (repeat === "none") repeat = "weekly";
  }
  let date = dates[0] || null;
  const nd = NUM_DATE.exec(text);
  if (!date && nd) {
    let a = +nd[1], b = +nd[2];
    const dayFirst = a > 12 ? true : b > 12 ? false : opts.dayFirst ?? dayFirstDefault();
    const dd = dayFirst ? a : b, mo = dayFirst ? b : a, yr = nd[3] ? (nd[3].length === 2 ? 2000 + +nd[3] : +nd[3]) : 0;
    date = nextDate(now, dd, mo, yr);
    if (!date) return none;
    text = text.replace(NUM_DATE, " ");
  }
  const nth = NTH.exec(text);
  if (!date && nth) { date = nextDate(now, +nth[1]); text = text.replace(NTH, " "); }
  if (!date) date = hasDay(text.toLowerCase(), now);
  // the time: "9:30", "8pm", or a bare "at 5" (1-6 read as afternoon, 7-11 as morning)
  const cm = CLOCK.exec(text), ba = !cm && BARE_AT.exec(text);
  if (date || cm || ba || repeat !== "none") {
    let time = "";
    if (cm || ba) {
      let h, mi = 0;
      if (ba) { h = +ba[1]; if (h >= 1 && h <= 6) h += 12; }
      else if (cm[1] !== undefined) { h = +cm[1]; if (cm[2] !== undefined) mi = +cm[2]; const ap = cm[3].toLowerCase(); if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0; }
      else { h = +cm[4]; mi = +cm[5]; }
      if (h > 23 || mi > 59) return none;
      time = `${pad(h)}:${pad(mi)}`;
      if (!date) { const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, mi); date = at < now ? addDays(t, 1) : t; }
      text = text.replace(cm ? CLOCK : BARE_AT, " ");
    }
    if (!date) date = t;
    let title = stripDay(text).replace(/\b(?:and|&)\b(?=\s*(?:,|$))/gi, " ");
    title = title.replace(/[,]/g, " ").replace(/\s+/g, " ").trim().replace(/\s+(at|on|every)$|^(at|on)\s+/gi, "").replace(/\s+(at|on)$/i, "").trim();
    if (!title) return none;
    const q = { kind: "event", title: title[0].toUpperCase() + title.slice(1), date, time };
    if (repeat !== "none") q.repeat = repeat;
    if (remind >= 0) q.remind = remind;
    if (dates.length > 1) q.dates = dates;
    return q;
  }
  return none;
}
export function describeQuick(q) {
  switch (q.kind) {
    case "grocery": return `Add "${q.qty ? q.qty + (q.unit ? " " + q.unit : "") + " " : ""}${q.title}" to the shopping list`;
    case "event": {
      const when = (q.dates || [q.date]).map(shortDate).join(", ");
      const rep = { daily: ", every day", weekly: ", every week", monthly: ", every month", yearly: ", every year" }[q.repeat] || "";
      return `Add "${q.title}" to the calendar on ${when}${q.time ? " at " + q.time : ""}${rep}${q.remind >= 0 ? ", with a reminder" : ""}`;
    }
    case "timer": return `Start a ${q.seconds % 60 === 0 ? q.seconds / 60 + " min" : q.seconds + " s"} timer${q.title ? ` "${q.title}"` : ""}`;
    case "note": return `Save a quick note "${q.title}"`;
    default: return "";
  }
}

// ======================================================== search
/** Everything that mentions all the words typed (any order), best first: lists and their items, recipes, notes, events, chores. */
export function search(state, query, max = 30) {
  const words = String(query ?? "").toLowerCase().split(" ").filter(Boolean); if (!words.length) return [];
  const score = (title, body) => {
    const t = String(title ?? "").toLowerCase(), all = t + " " + String(body ?? "").toLowerCase();
    if (!words.every((w) => all.includes(w))) return 0;
    return 1 + (words.every((w) => t.includes(w)) ? 10 : 0) + (t.startsWith(words[0]) ? 5 : 0);
  };
  const hits = [];
  const hit = (app, id, title, detail, sc) => { if (sc > 0) hits.push({ app, id, title, detail, score: sc }); };
  for (const l of state.lists) {
    hit("shopping", l.id, l.title, `${l.isTemplate ? "template" : "list"} · ${l.entries.filter((e) => e.done).length}/${l.entries.length} ticked`, score(l.title, l.store));
    for (const e of l.entries) hit("shopping", l.id, display(e), `on "${l.title}"${e.done ? " (ticked)" : ""}`, score(e.label, e.category + " " + e.notes) - 1);
  }
  for (const r of state.recipes) hit("recipes", r.id, r.title, "recipe" + (r.tags?.length ? " · " + r.tags.join(", ") : ""), score(r.title, (r.tags || []).join(" ") + " " + r.ingredients.map((i) => i.text).join(" ") + " " + r.notes));
  for (const n of state.notes) { const first = (n.text || "").split("\n").find((x) => x.trim()) || ""; hit("notes", n.id, n.title || "Note", "note · " + (first.length > 40 ? first.slice(0, 39) + "…" : first), score(n.title, n.text)); }
  for (const e of state.events) hit("calendar", e.id, e.title, `event · ${shortDate(e.date)}${e.time ? " " + e.time : ""}${e.repeat !== "none" ? " (" + e.repeat + ")" : ""}`, score(e.title, e.notes));
  for (const c of state.charts) for (const ch of c.chores.filter((x) => !x.archived)) hit("chores", c.id, ch.name, `chore on "${c.title}"`, score(ch.name, ""));
  const best = new Map();
  for (const h of hits) { const k = h.app + "|" + h.id + "|" + h.title; if (!best.has(k) || best.get(k).score < h.score) best.set(k, h); }
  return [...best.values()].sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, max);
}

// ======================================================== exports
const csvCell = (s) => { s = String(s ?? ""); return /[,"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const printPage = (title, body) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>` +
  "body{font-family:Georgia,'Segoe UI',serif;margin:24px;color:#222}h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:16px 0 4px;border-bottom:1px solid #999}" +
  ".meta{color:#666;font-size:12px}ul{list-style:none;padding:0;margin:0}li{padding:3px 0;font-size:14px}ol li{list-style:decimal;margin-left:22px}" +
  ".box{display:inline-block;width:12px;height:12px;border:1.5px solid #333;margin-right:8px;vertical-align:-1px;text-align:center;font-size:11px;line-height:12px}" +
  "table{border-collapse:collapse;width:100%;font-size:13px}td,th{border:1px solid #888;padding:5px;text-align:left}th{background:#eee}.done{text-decoration:line-through;color:#777}" +
  "@media print{body{margin:10mm}.noprint{display:none}}</style></head><body><p class=\"noprint meta\">Printed from Real World Terminal. Use your browser's Print (Ctrl+P) to print or save as PDF.</p>" + body + "</body></html>";

export function listCsv(l) {
  let s = "Done,Item,Quantity,Unit,Category,Notes\n";
  for (const e of ordered(l)) s += [e.done ? "yes" : "", e.label, e.qty, e.unit, e.category, e.notes].map(csvCell).join(",") + "\n";
  return s;
}
export function listMarkdown(l, aisles) {
  let s = `# ${l.title}\n\n`;
  for (const { category, items } of byAisle(l, aisles)) { s += `## ${category}\n\n`; for (const e of items) s += `- [${e.done ? "x" : " "}] ${display(e)}${blank(e.notes) ? "" : " - " + e.notes}\n`; s += "\n"; }
  return s;
}
/** blank = empty boxes (a reusable printout). */
export function listPrint(l, aisles, blankBoxes = false) {
  let b = `<h1>${esc(l.title)}</h1><div class="meta">${l.store ? esc(l.store) + " · " : ""}${l.entries.length} items</div>`;
  for (const { category, items } of byAisle(l, aisles)) {
    b += `<h2>${esc(category)}</h2><ul>`;
    for (const e of items) { const d = !blankBoxes && e.done; b += `<li${d ? ' class="done"' : ""}><span class="box">${d ? "✓" : ""}</span>${esc(display(e))}${blank(e.notes) ? "" : ` <span class="meta">(${esc(e.notes)})</span>`}</li>`; }
    b += "</ul>";
  }
  if (!blank(l.notes)) b += `<h2>Notes</h2><p>${esc(l.notes)}</p>`;
  return printPage(l.title, b);
}
export function choreCsv(chart, anyDay) {
  let s = "Date,Day,Chore,For,Done\n";
  for (const o of choreWeek(chart, anyDay)) s += [o.date, DAY_NAMES[dow(o.date)], o.chore.name, chart.members.find((m) => m.id === o.memberId)?.name ?? "", o.done ? "yes" : ""].map(csvCell).join(",") + "\n";
  return s;
}
export function chorePrint(chart, anyDay, blankBoxes = false) {
  const ws = weekStart(anyDay), occ = choreWeek(chart, ws);
  let b = `<h1>${esc(chart.title)}</h1><div class="meta">Week of ${esc(longDate(ws))}</div><table><tr><th>Chore</th><th>For</th>`;
  for (let d = 0; d < 7; d++) b += `<th>${esc(shortDate(addDays(ws, d)).replace(/ \w+$/, ""))}</th>`;
  b += "</tr>";
  for (const c of chart.chores.filter((x) => !x.archived)) {
    const mine = occ.filter((o) => o.chore.id === c.id); if (!mine.length) continue;
    const who = chart.members.find((m) => m.id === mine[0].memberId)?.name ?? "";
    b += `<tr><td>${esc(c.name)}</td><td>${esc(who)}</td>`;
    for (let d = 0; d < 7; d++) { const o = mine.find((x) => x.date === addDays(ws, d)); b += o ? `<td><span class="box">${!blankBoxes && o.done ? "✓" : ""}</span></td>` : "<td></td>"; }
    b += "</tr>";
  }
  return printPage(chart.title, b + "</table>");
}
export const notesMarkdown = (notes) => notes.map((n) => `## ${n.title || "Note"}\n\n${n.text}\n`).join("\n---\n\n");
const recipeMeta = (r, f) => `Serves ${Math.round(r.servings * f)}${r.prepMinutes + r.cookMinutes > 0 ? ` · prep ${r.prepMinutes} min · cook ${r.cookMinutes} min` : ""}`;
export function recipeMarkdown(r, f = 1) {
  let s = `# ${r.title}\n\n${recipeMeta(r, f)}\n\n## Ingredients\n\n`;
  for (const i of r.ingredients) s += `- ${scaleLine(i.text, f)}\n`;
  s += "\n## Method\n\n"; r.steps.forEach((st, k) => (s += `${k + 1}. ${st}\n`));
  if (!blank(r.notes)) s += `\n## Notes\n\n${r.notes}\n`;
  return s;
}
export function recipePrint(r, f = 1) {
  let b = `<h1>${esc(r.title)}</h1><div class="meta">${esc(recipeMeta(r, f))}</div><h2>Ingredients</h2><ul>`;
  for (const i of r.ingredients) b += `<li>${esc(scaleLine(i.text, f))}</li>`;
  b += "</ul><h2>Method</h2><ol>"; for (const s of r.steps) b += `<li>${esc(s)}</li>`; b += "</ol>";
  if (!blank(r.notes)) b += `<h2>Notes</h2><p>${esc(r.notes)}</p>`;
  return printPage(r.title, b);
}

// ======================================================== the whole desk: defaults, loading, backups
export const APP_IDS = ["today", "shopping", "recipes", "meals", "dinner", "chores", "home", "garden", "pets", "money", "calendar", "tasks", "notes", "writing", "links", "timers", "calc", "settings"];
/** Backup format version. 1: the first ten apps. 2: adds home, money, pets, garden, tasks, dinner, links and writing
 *  (a version 1 backup loads with those empty). */
export const VERSION = 2;
export function emptyState(todayStr = today()) {
  return { format: "real-world-terminal", version: VERSION, sample: false, lists: [], pantry: { items: [] }, aisles: {}, recipes: [], meals: {}, charts: [], events: [],
    timers: [], focus: newFocus(), notes: [], trash: [], rung: {},
    home: HM.emptyHome(), money: MN.emptyMoney(), pets: PT.emptyHousehold(), garden: GDS.blankGarden(todayStr),
    tasks: [], dinner: HS.emptyDinner(), links: [], writing: HS.emptyWriting(), damaged: {},
    settings: { wallpaper: "meadow", sound: "chime", volume: 0.6, notify: false, motion: true, weekStartsMonday: true } };
}
const arr = (v) => (Array.isArray(v) ? v : []);
/** Pets and Garden keep the prototypes' own checks: a damaged section is set aside (kept in `damaged`, never dropped)
 *  and the app starts that section empty. */
function section(raw, key, validate, migrate, schema, fresh, damaged) {
  const v = raw[key];
  if (v == null) return fresh;
  let data = v;
  try { if (migrate && v && typeof v === "object" && v.schema && v.schema < schema) data = migrate(v, v.schema); } catch { /* checked below */ }
  const bad = validate(data);
  if (!bad) return data;
  damaged[key] = { problem: bad, data: v };
  return fresh;
}
/** Fills in anything missing (old or hand-edited backups) so the app can trust the shape. */
export function normalize(raw, todayStr = today()) {
  const s = emptyState(todayStr); if (!raw || typeof raw !== "object") return s;
  for (const k of ["lists", "recipes", "charts", "events", "timers", "notes", "trash", "tasks", "links"]) if (Array.isArray(raw[k])) s[k] = raw[k];
  if (raw.pantry && Array.isArray(raw.pantry.items)) s.pantry = raw.pantry;
  for (const k of ["aisles", "meals", "rung"]) if (raw[k] && typeof raw[k] === "object") s[k] = raw[k];
  if (raw.focus && typeof raw.focus === "object") s.focus = { ...newFocus(), ...raw.focus, days: Array.isArray(raw.focus.days) ? raw.focus.days : [] };
  if (raw.settings && typeof raw.settings === "object") s.settings = { ...s.settings, ...raw.settings };
  s.sample = raw.sample === true;
  for (const l of s.lists) { l.entries = Array.isArray(l.entries) ? l.entries : []; l.entries.forEach((e, i) => { e.sortOrder ??= i; e.category ??= ""; e.qty ??= ""; e.unit ??= ""; e.notes ??= ""; }); }
  for (const r of s.recipes) { r.ingredients ||= []; r.steps ||= []; r.tags ||= []; r.servings ||= 4; r.notes ??= ""; }
  for (const c of s.charts) { c.members ||= []; c.chores ||= []; c.done ||= []; for (const ch of c.chores) { ch.rotation ||= []; ch.days ||= []; ch.everyWeeks ||= 1; } }
  for (const e of s.events) { e.repeat ||= "none"; e.time ??= ""; e.endDate ??= ""; e.remind ??= -1; e.notes ??= ""; e.color ??= ""; }
  for (const n of s.notes) { n.text ??= ""; n.title ??= ""; }
  // version 2 sections (absent from version 1 backups, which load with them empty)
  if (raw.home && typeof raw.home === "object") for (const k of ["assets", "upkeep", "jobs", "kits"]) s.home[k] = arr(raw.home[k]);
  for (const u of s.home.upkeep) { u.history = arr(u.history); u.every ||= { n: 1, unit: "month" }; }
  for (const k of s.home.kits) k.items = arr(k.items);
  if (raw.money && typeof raw.money === "object") {
    if (Array.isArray(raw.money.cats) && raw.money.cats.length) s.money.cats = raw.money.cats;
    for (const k of ["tx", "bills", "goals"]) s.money[k] = arr(raw.money[k]);
    if (typeof raw.money.symbol === "string") s.money.symbol = raw.money.symbol.slice(0, 4);
    s.money.tx = s.money.tx.filter((t) => t && Number.isSafeInteger(t.amount) && typeof t.date === "string");
    for (const b of s.money.bills) { b.paid = arr(b.paid); b.covered ??= null; }
    for (const g of s.money.goals) { g.history = arr(g.history); g.saved = Number.isSafeInteger(g.saved) ? g.saved : 0; }
  }
  for (const t of s.tasks) { t.history = arr(t.history); t.done = !!t.done; t.due ??= ""; t.doneOn ??= ""; t.rule ??= null; }
  if (raw.dinner && typeof raw.dinner === "object") s.dinner = { ideas: arr(raw.dinner.ideas), picks: arr(raw.dinner.picks) };
  if (raw.writing && typeof raw.writing === "object") s.writing = { goal: Number.isInteger(raw.writing.goal) ? raw.writing.goal : 500, projects: arr(raw.writing.projects), days: arr(raw.writing.days), subs: arr(raw.writing.subs) };
  s.damaged = raw.damaged && typeof raw.damaged === "object" ? { ...raw.damaged } : {};
  s.pets = section(raw, "pets", PT.validateHousehold, PT.migrate, PT.SCHEMA, s.pets, s.damaged);
  s.garden = section(raw, "garden", GD.validateGarden, null, GD.SCHEMA, s.garden, s.damaged);
  s.version = VERSION;
  return s;
}
/** Records with ids: the newer copy wins, nothing only one side has is lost. Returns [added, updated]. */
function mergeById(mine, theirs, extra) {
  let added = 0, updated = 0;
  for (const r of theirs) {
    if (!r || !r.id) continue;
    const i = mine.findIndex((x) => x.id === r.id);
    if (i < 0) { mine.push(r); added++; }
    else { const newer = String(r.modified ?? "") > String(mine[i].modified ?? ""); if (extra) extra(mine[i], r, newer); if (newer) { mine[i] = extra ? { ...r, ...extra.keep?.(mine[i], r) } : r; updated++; } }
  }
  return [added, updated];
}
/** Combines a backup with what's here: records on both sides keep the newer copy, every chore tick, upkeep tick and
 *  word count is kept, nothing only one side has is lost. Pets and Garden come over whole: the newer copy is kept
 *  (an example on one side gives way to real records on the other). Returns counts for a message. */
export function mergeStates(mine, theirs) {
  const out = normalize(JSON.parse(JSON.stringify(mine))), other = normalize(theirs);
  let added = 0, updated = 0;
  const add = ([a, u]) => { added += a; updated += u; };
  for (const k of ["lists", "recipes", "events", "notes", "timers", "tasks", "links"]) add(mergeById(out[k], other[k]));
  for (const c of other.charts) {
    const m = out.charts.find((x) => x.id === c.id);
    if (!m) { out.charts.push(c); added++; continue; }
    const newer = String(c.modified ?? "") > String(m.modified ?? "");
    for (const p of c.members) { const i = m.members.findIndex((x) => x.id === p.id); if (i < 0) m.members.push(p); else if (newer) m.members[i] = p; }
    for (const ch of c.chores) { const i = m.chores.findIndex((x) => x.id === ch.id); if (i < 0) m.chores.push(ch); else if (newer) m.chores[i] = ch; }
    for (const d of c.done) if (!m.done.some((x) => x.key === d.key)) m.done.push(d);
    updated++;
  }
  for (const p of other.pantry.items) if (!pantryFind(out.pantry, p.label)) out.pantry.items.push(p);
  for (const [w, plan] of Object.entries(other.meals)) {
    const m = out.meals[w]; if (!m) { out.meals[w] = plan; continue; }
    for (const s of plan.slots) if (!mealAt(m, s.date, s.meal)) m.slots.push(s);
  }
  for (const [k, v] of Object.entries(other.aisles)) if (!out.aisles[k]) out.aisles[k] = v;
  for (const d of other.focus.days) { const m = out.focus.days.find((x) => x.date === d.date); if (!m) out.focus.days.push(d); else { m.sessions = Math.max(m.sessions, d.sessions); m.minutes = Math.max(m.minutes, d.minutes); } }
  // home: upkeep ticks from both sides are kept whichever copy is newer
  const unionHistory = (a, b) => { const h = [...new Set([...a.history, ...b.history])].sort(); a.history = h; b.history = h; };
  for (const k of ["assets", "jobs", "kits"]) add(mergeById(out.home[k], other.home[k]));
  add(mergeById(out.home.upkeep, other.home.upkeep, unionHistory));
  for (const c of other.money.cats) if (!out.money.cats.some((x) => x.id === c.id)) out.money.cats.push(c);
  for (const k of ["tx", "bills", "goals"]) add(mergeById(out.money[k], other.money[k]));
  for (const i of other.dinner.ideas) if (!out.dinner.ideas.some((x) => x.name.toLowerCase() === i.name.toLowerCase())) { out.dinner.ideas.push(i); added++; }
  for (const k of ["projects", "subs"]) add(mergeById(out.writing[k], other.writing[k]));
  for (const d of other.writing.days) { const m = out.writing.days.find((x) => x.date === d.date && x.project === d.project); if (!m) out.writing.days.push(d); else m.words = Math.max(m.words, d.words); }
  for (const k of ["pets", "garden"]) {
    const isEmpty = (x) => (k === "pets" ? !x.pets.length : !x.journal.length && !x.seasons.some((s) => s.beds.length));
    const a = out[k], b = other[k];
    if (isEmpty(b)) continue;
    if (isEmpty(a) || (a.example && !b.example) || (a.example === b.example && String(b.modified ?? "") > String(a.modified ?? ""))) { out[k] = b; updated++; }
  }
  return { state: out, added, updated };
}

/** A made-up household to look around with. Everything is dated around `todayStr`. */
export function demoState(todayStr) {
  const s = emptyState(todayStr), ws = weekStart(todayStr);
  s.sample = true;
  s.home = HM.sampleHome(todayStr); s.money = MN.sampleMoney(todayStr); s.pets = PTS.sampleHousehold(todayStr); s.garden = GDS.sampleGarden(todayStr);
  Object.assign(s, HS.sampleHouse(todayStr));
  const soup = newRecipe("Tomato and lentil soup");
  Object.assign(soup, { servings: 4, prepMinutes: 10, cookMinutes: 30, tags: ["soup", "veggie"], notes: "Freezes well. Add a squeeze of lemon at the end." });
  setIngredients(soup, "2 onions, chopped\n3 cloves garlic\n1 1/2 cups red lentils\n2 tins chopped tomatoes\n1 l vegetable stock\n1 tsp cumin\nsalt to taste");
  setSteps(soup, "Soften the onions in a little oil for 8 minutes.\nAdd the garlic and cumin and stir for 1 minute.\nAdd the lentils, tomatoes and stock and simmer for 20 minutes.\nBlend until smooth and season.");
  const pancakes = newRecipe("Saturday pancakes");
  Object.assign(pancakes, { servings: 2, prepMinutes: 5, cookMinutes: 15, tags: ["breakfast"] });
  setIngredients(pancakes, "1 cup flour\n1 egg\n1 cup milk\n1 tbsp sugar\n1/2 tsp baking powder\nbutter for the pan");
  setSteps(pancakes, "Whisk everything into a smooth batter and rest it for 5 minutes.\nCook ladlefuls in a buttered pan, 2 minutes a side.");
  const curry = newRecipe("Chickpea curry");
  Object.assign(curry, { servings: 4, prepMinutes: 10, cookMinutes: 25, tags: ["veggie", "spicy"] });
  setIngredients(curry, "1 onion, sliced\n2 tins chickpeas\n1 tin coconut milk\n2 tbsp curry paste\n200 g spinach\nrice to serve");
  setSteps(curry, "Fry the onion with the curry paste for 5 minutes.\nAdd the chickpeas and coconut milk and simmer for 15 minutes.\nStir in the spinach until it wilts.");
  s.recipes.push(soup, pancakes, curry);

  const plan = { slots: [] };
  putMeal(plan, addDays(ws, 0), "dinner", soup, 4);
  putMeal(plan, addDays(ws, 2), "dinner", curry, 4);
  putMeal(plan, addDays(ws, 5), "breakfast", pancakes, 4);
  putMeal(plan, addDays(ws, 4), "dinner", null, 0, "Pizza night out");
  s.meals[ws] = plan;

  s.pantry.items.push(...[["salt", "Cupboard", true, true], ["cumin", "Cupboard", true, false], ["flour", "Cupboard", true, true], ["rice", "Cupboard", false, true], ["olive oil", "Cupboard", true, true], ["coffee", "Drinks", false, true]]
    .map(([label, category, have, staple]) => ({ id: uid("p"), label, category, have, staple })));

  const list = newList("Weekly shop", "Corner market");
  for (const [l, q, u, c] of [["Bananas", "6", "", "Fruit & veg"], ["Milk", "2", "l", "Dairy"], ["Bread", "1", "", "Bakery"], ["Eggs", "12", "", "Dairy"], ["Washing-up liquid", "", "", "Household"], ["Apples", "4", "", "Fruit & veg"]]) addEntry(list, l, q, u, c);
  list.entries[2].done = true;
  addMealShopping(plan, ws, s.recipes, list, s.pantry, null);
  addLowTo(s.pantry, list);
  const party = newList("Picnic basics"); party.isTemplate = true;
  for (const [l, c] of [["Bread rolls", "Bakery"], ["Cheese", "Dairy"], ["Lemonade", "Drinks"], ["Crisps", "Snacks"], ["Napkins", "Household"]]) addEntry(party, l, "", "", c);
  s.lists.push(list, party);
  s.aisles[storeKey("Corner market")] = ["Fruit & veg", "Bakery", "Dairy", "Cupboard", "Household"];

  const chart = newChart("House chores");
  const a = addMember(chart, "Sam"), b = addMember(chart, "Alex"), c = addMember(chart, "Robin");
  addChore(chart, "Bins out", "", [2], ws, 1, [a.id, b.id, c.id]);
  addChore(chart, "Hoover the stairs", b.id, [5], ws);
  addChore(chart, "Water the plants", c.id, [0, 3], ws);
  addChore(chart, "Wash the car", a.id, [6], ws, 2);
  addChore(chart, "Unload the dishwasher", "", [0, 1, 2, 3, 4, 5, 6], ws, 1, [a.id, b.id, c.id]);
  for (const o of choreWeek(chart, ws)) if (o.date < todayStr) toggleChore(chart, o);
  s.charts.push(chart);

  const ev = (title, date, time = "", extra = {}) => { const e = newEvent(title, date, time); Object.assign(e, extra); s.events.push(e); return e; };
  ev("Dentist", addDays(todayStr, 1), "09:30", { color: "health", remind: 60 });
  ev("Book club", addDays(ws, 3), "19:00", { color: "fun", repeat: "weekly" });
  ev("Rent", `${todayStr.slice(0, 7)}-01`, "", { color: "bills", repeat: "monthly", remind: 0 });
  ev("Robin's birthday", addDays(todayStr, 9), "", { color: "family", repeat: "yearly" });
  ev("Weekend away", addDays(ws, 12), "", { endDate: addDays(ws, 14), color: "family" });
  ev("Team planning", todayStr, "14:00", { color: "work" });

  const note = newRecord("note", "Garden jobs", { text: "# Before the frost\n[x] Bring in the pots\n[ ] Cover the herbs\n[ ] Clear the gutters\n\nAsk next door about the **ladder**.", pinned: true });
  const ideas = newRecord("note", "Gift ideas", { text: "- Seed packets\n- A good bread knife\n- _Board game_ for the cabin", pinned: false });
  s.notes.push(note, ideas);

  addTimer(s.timers, "Tea", 240);
  addTimer(s.timers, "Bread proving", 45 * 60);
  for (let k = 1; k <= 3; k++) s.focus.days.push({ date: addDays(todayStr, -k), sessions: 4 - k, minutes: (4 - k) * 25 });
  return s;
}
