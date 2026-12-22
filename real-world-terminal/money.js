// Real World Terminal · Money: income and spending you type in, categories, monthly totals, budgets, recurring bills,
// savings goals and CSV in and out. Every amount is a whole number of cents (no floating-point money), and nothing here
// knows about banks, prices or tax: it only adds up what you entered. Not financial advice. No DOM. MIT licence.
import * as D from "./days.js";
import * as R from "./recur.js";

export const NOT_ADVICE = "Money adds up what you type in. It doesn't connect to a bank, and it isn't financial advice.";
export const KINDS = ["expense", "income"];
const uid = (p) => p + "-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
const stamp = () => new Date().toISOString();
const text = (v, max = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fail = (m) => { throw new Error(m); };
const MAX = 100_000_000_00;   // a hundred million in cents: anything bigger is a typing slip

// ---------- cents ----------
/** "12.34", "1,234.50", "$12", "12,5" (comma decimal), "-3" -> whole cents; null when it isn't an amount. */
export function parseCents(input) {
  let s = String(input ?? "").trim().replace(/[\s'’]/g, "").replace(/^[^\d.,+-]+/, "").replace(/[^\d.,]+$/, "");
  if (!s) return null;
  let sign = 1;
  if (s[0] === "-" || s[0] === "+") { if (s[0] === "-") sign = -1; s = s.slice(1).replace(/^[^\d.,+-]+/, ""); }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  let whole, frac = "";
  if (lastDot >= 0 && lastComma >= 0) {   // both: the later one is the decimal mark
    const dec = Math.max(lastDot, lastComma), other = dec === lastDot ? "," : ".";
    whole = s.slice(0, dec).split(other).join(""); frac = s.slice(dec + 1);
    if (whole.includes(s[dec])) return null;
  } else if (lastComma >= 0) {
    const parts = s.split(",");
    if (parts.length === 2 && parts[1].length !== 3) { whole = parts[0]; frac = parts[1]; }   // "12,5" or "12,50"
    else { if (parts.slice(1).some((p) => p.length !== 3)) return null; whole = parts.join(""); }
  } else if (lastDot >= 0) {
    const parts = s.split(".");
    if (parts.length === 2) { whole = parts[0]; frac = parts[1]; }
    else { if (parts.slice(1).some((p) => p.length !== 3)) return null; whole = parts.join(""); }   // "1.234.567"
  } else whole = s;
  if (!/^\d*$/.test(whole) || !/^\d*$/.test(frac) || frac.length > 2 || (!whole && !frac)) return null;
  const cents = Number(whole || "0") * 100 + Number((frac + "00").slice(0, 2));
  return Number.isSafeInteger(cents) ? sign * cents : null;
}
/** 123456 -> "$1,234.56"; negative -> "-$1,234.56". */
export function fmtCents(cents, symbol = "$") {
  const c = Math.round(cents || 0), neg = c < 0, a = Math.abs(c);
  const whole = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ","), frac = String(a % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${symbol}${whole}.${frac}`;
}
/** Plain "1234.56" for CSV and inputs. */
export const plainCents = (c) => `${c < 0 ? "-" : ""}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, "0")}`;
/** A share of a whole, in whole percent, never NaN. */
export const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

// ---------- the book ----------
export const DEFAULT_CATS = [["Housing", "expense"], ["Bills & utilities", "expense"], ["Groceries", "expense"], ["Eating out", "expense"], ["Transport", "expense"],
  ["Health", "expense"], ["Pets", "expense"], ["Home & garden", "expense"], ["Fun", "expense"], ["Gifts", "expense"], ["Other", "expense"],
  ["Pay", "income"], ["Other income", "income"]];
export function emptyMoney() {
  return { symbol: "$", cats: DEFAULT_CATS.map(([name, kind]) => ({ id: "cat-" + name.toLowerCase().replace(/[^a-z]+/g, "-"), name, kind, budget: 0 })), tx: [], bills: [], goals: [] };
}
export const catOf = (m, id) => m.cats.find((c) => c.id === id) || null;
export function addCat(m, name, kind = "expense") {
  const n = text(name, 40) || fail("Give the category a name.");
  if (!KINDS.includes(kind)) fail("Choose spending or income.");
  if (m.cats.some((c) => c.name.toLowerCase() === n.toLowerCase() && c.kind === kind)) fail(`There's already a "${n}" category.`);
  const c = { id: uid("cat"), name: n, kind, budget: 0 }; m.cats.push(c); return c;
}
/** Budget per month for a spending category, in cents (0 = none). */
export function setBudget(m, catId, cents) {
  const c = catOf(m, catId) || fail("That category is gone.");
  if (c.kind !== "expense") fail("Budgets are for spending categories.");
  if (!Number.isSafeInteger(cents) || cents < 0 || cents > MAX) fail("A budget must be an amount of zero or more.");
  c.budget = cents; return c;
}

// ---------- transactions ----------
function txFields(m, v) {
  if (!D.isISO(v.date)) fail("Pick a real date.");
  const kind = KINDS.includes(v.kind) ? v.kind : fail("Choose spending or income.");
  const amount = typeof v.amount === "number" ? v.amount : parseCents(v.amount);
  if (amount == null || !Number.isSafeInteger(amount) || amount <= 0) fail("The amount must be more than zero, like 12.50.");
  if (amount > MAX) fail("That amount looks too large to be right.");
  const cat = v.cat && catOf(m, v.cat) ? v.cat : (m.cats.find((c) => c.kind === kind && /^other/i.test(c.name)) || m.cats.find((c) => c.kind === kind))?.id || "";
  return { date: v.date, kind, amount, cat, note: text(v.note, 160), bill: v.bill || "" };
}
export function addTx(m, v) { const t = { id: uid("tx"), ...txFields(m, v), modified: stamp() }; m.tx.push(t); return t; }
export function updateTx(m, id, v) { const t = m.tx.find((x) => x.id === id) || fail("That entry is gone."); Object.assign(t, txFields(m, { ...t, ...v }), { modified: stamp() }); return t; }
export function removeTx(m, id) { m.tx = m.tx.filter((t) => t.id !== id); }
export const ymOf = (iso) => iso.slice(0, 7);
export function txIn(m, ym) { return m.tx.filter((t) => t.date.startsWith(ym + "-")).sort((a, b) => b.date.localeCompare(a.date) || b.modified.localeCompare(a.modified)); }
/** { income, expense, net } in cents for a month "YYYY-MM". */
export function monthTotals(m, ym) {
  let income = 0, expense = 0;
  for (const t of m.tx) if (t.date.startsWith(ym + "-")) { if (t.kind === "income") income += t.amount; else expense += t.amount; }
  return { income, expense, net: income - expense };
}
/** The n months ending with `endYm`, oldest first. */
export function monthList(endYm, n) {
  const out = []; let iso = endYm + "-01";
  for (let i = 0; i < n; i++) { out.unshift(ymOf(iso)); iso = D.addMonths(iso, -1); }
  return out;
}
export const monthSeries = (m, endYm, n = 6) => monthList(endYm, n).map((ym) => ({ ym, ...monthTotals(m, ym) }));
export function monthLabel(ym, long = false) { const [y, mo] = ym.split("-").map(Number); return long ? `${D.MONTHS[mo - 1]} ${y}` : `${D.MONTHS[mo - 1].slice(0, 3)} ${String(y).slice(2)}`; }
/** Spending (or income) per category for a month, largest first; uncategorised lines go to "Other". */
export function categoryTotals(m, ym, kind = "expense") {
  const by = new Map();
  for (const t of m.tx) if (t.kind === kind && t.date.startsWith(ym + "-")) by.set(t.cat, (by.get(t.cat) || 0) + t.amount);
  return [...by].map(([cat, cents]) => ({ cat, name: catOf(m, cat)?.name || "Other", cents })).sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
}
/** Every spending category with a budget: spent, left (negative when over) and a whole percent. */
export function budgetProgress(m, ym) {
  const spent = new Map(categoryTotals(m, ym).map((x) => [x.cat, x.cents]));
  return m.cats.filter((c) => c.kind === "expense" && c.budget > 0).map((c) => {
    const s = spent.get(c.id) || 0;
    return { cat: c.id, name: c.name, budget: c.budget, spent: s, left: c.budget - s, pct: pct(s, c.budget), over: s > c.budget };
  });
}

// ---------- recurring bills ----------
function billFields(m, v) {
  const title = text(v.title, 60) || fail("Name the bill.");
  const amount = typeof v.amount === "number" ? v.amount : parseCents(v.amount);
  if (amount == null || amount <= 0 || amount > MAX) fail("The bill amount must be more than zero.");
  if (!D.isISO(v.start)) fail("The bill needs a first due date.");
  const bad = R.ruleProblem(v.rule); if (bad) fail(`Repeat: ${bad}.`);
  return { title, amount, cat: v.cat && catOf(m, v.cat) ? v.cat : "", start: v.start, rule: v.rule, autoLog: v.autoLog !== false, note: text(v.note, 160) };
}
export function addBill(m, v) { const b = { id: uid("bill"), ...billFields(m, v), covered: null, paid: [], modified: stamp() }; m.bills.push(b); return b; }
export function updateBill(m, id, v) {
  const b = m.bills.find((x) => x.id === id) || fail("That bill is gone.");
  Object.assign(b, billFields(m, { ...b, ...v }), { modified: stamp() });
  if (b.covered && b.covered < b.start) b.covered = null;
  return b;
}
export function removeBill(m, id) { m.bills = m.bills.filter((b) => b.id !== id); }
export const billNext = (b) => (b.covered ? R.after(b.rule, b.start, b.covered) : R.onOrAfter(b.rule, b.start, b.start));
/** Unpaid dates of a bill from its next due date up to `to`. */
export const billDates = (b, to, limit = 40) => { const n = billNext(b); return n && n <= to ? R.between(b.rule, b.start, n, to, limit) : []; };
/** Marks the next due date paid on `on` and (unless the bill says not to) logs it as spending. Returns the next due date. */
export function payBill(m, id, on) {
  const b = m.bills.find((x) => x.id === id) || fail("That bill is gone.");
  if (!D.isISO(on)) fail("Pick a date.");
  const due = billNext(b) || fail("This bill has ended.");
  const t = b.autoLog ? addTx(m, { date: on, kind: "expense", amount: b.amount, cat: b.cat, note: b.title, bill: b.id }) : null;
  b.paid.push({ due, on, tx: t?.id || "", prev: b.covered });
  if (b.paid.length > 400) b.paid.splice(0, b.paid.length - 400);
  b.covered = due; b.modified = stamp();
  return billNext(b);
}
export function undoPay(m, id) {
  const b = m.bills.find((x) => x.id === id) || fail("That bill is gone.");
  const last = b.paid.pop() || fail("Nothing to undo on this bill.");
  if (last.tx) removeTx(m, last.tx);
  b.covered = last.prev ?? null; b.modified = stamp();
  return billNext(b);
}
/** Bills due from `from` to `to` (overdue ones from their due date), soonest first. */
export function billsDue(m, from, to) {
  const out = [];
  for (const b of m.bills) for (const d of billDates(b, to)) if (d >= from || d === billNext(b)) out.push({ bill: b, date: d });
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.bill.title.localeCompare(b.bill.title));
}
/** What the bills add up to in a month (every due date in it, paid or not). */
export function billsInMonth(m, ym) {
  const from = ym + "-01", to = D.lastOfMonth(from); let total = 0, count = 0;
  for (const b of m.bills) for (const d of R.between(b.rule, b.start, from, to, 40)) { total += b.amount; count++; void d; }
  return { total, count };
}

// ---------- savings goals ----------
export function addGoal(m, v) {
  const name = text(v.name, 60) || fail("Name the goal.");
  const target = typeof v.target === "number" ? v.target : parseCents(v.target);
  if (target == null || target <= 0 || target > MAX) fail("The goal needs an amount more than zero.");
  if (v.by && !D.isISO(v.by)) fail("The target date isn't a real date.");
  const g = { id: uid("goal"), name, target, by: v.by || "", saved: 0, history: [], modified: stamp() }; m.goals.push(g); return g;
}
/** Puts money in (positive) or takes it out (negative); the saved total never goes below zero. */
export function addToGoal(m, id, cents, on) {
  const g = m.goals.find((x) => x.id === id) || fail("That goal is gone.");
  if (!Number.isSafeInteger(cents) || cents === 0) fail("Type an amount, like 25.");
  if (!D.isISO(on)) fail("Pick a date.");
  const change = Math.max(-g.saved, cents);
  if (!change) fail("There's nothing saved to take out.");
  g.saved += change; g.history.push({ date: on, cents: change }); g.modified = stamp();
  return g;
}
export function removeGoal(m, id) { m.goals = m.goals.filter((g) => g.id !== id); }
/** pct, left, and (with a target date) whole months left and how much a month that needs, rounded up to the cent. */
export function goalProgress(g, today) {
  const left = Math.max(0, g.target - g.saved), out = { pct: Math.min(100, pct(g.saved, g.target)), left, done: g.saved >= g.target, months: null, perMonth: null };
  if (g.by && !out.done) {
    const months = Math.max(0, D.monthsBetween(today, g.by) + (D.parseISO(g.by).d >= D.parseISO(today).d ? 0 : -1));
    out.months = months; out.perMonth = months > 0 ? Math.ceil(left / months) : left;
  }
  return out;
}

// ---------- CSV ----------
export function csvCell(v) {
  if (v == null) return "";
  let s = String(v);
  if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function txCSV(m, list = m.tx) {
  const rows = [["Date", "Type", "Category", "Amount", "Note"]];
  for (const t of [...list].sort((a, b) => a.date.localeCompare(b.date))) rows.push([t.date, t.kind === "income" ? "income" : "spending", catOf(m, t.cat)?.name || "", plainCents(t.amount), t.note]);
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
/** RFC 4180 rows: quoted fields, doubled quotes, line breaks inside quotes. */
export function parseCSV(textIn) {
  const s = String(textIn ?? "").replace(/^\uFEFF/, ""), rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"' && cell === "") q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}
/** Reads a CSV with a header row: Date and Amount are needed; Type (income/spending), Category and Note are optional.
 *  Without a Type column a negative amount is spending and a positive one income. Unknown categories are created.
 *  A row exactly like one already here (date, type, amount, note) is skipped. Dates may be YYYY-MM-DD. */
export function importCSV(m, textIn) {
  const rows = parseCSV(textIn); if (rows.length < 2) return { added: 0, skipped: 0, errors: ["The file has no rows under a header."] };
  const head = rows[0].map((x) => x.trim().toLowerCase().replace(/^'/, ""));
  const col = (...names) => head.findIndex((x) => names.includes(x));
  const ci = { date: col("date", "day"), amount: col("amount", "value", "sum"), kind: col("type", "kind"), cat: col("category", "cat"), note: col("note", "notes", "description", "memo") };
  if (ci.date < 0 || ci.amount < 0) return { added: 0, skipped: 0, errors: ["The header needs at least Date and Amount columns."] };
  const seen = new Set(m.tx.map((t) => [t.date, t.kind, t.amount, t.note].join("|")));
  let added = 0, skipped = 0; const errors = [];
  rows.slice(1).forEach((r, i) => {
    const line = i + 2, get = (k) => (ci[k] >= 0 ? String(r[ci[k]] ?? "").trim().replace(/^'(?=[=+\-@])/, "") : "");
    const date = get("date"), raw = parseCents(get("amount"));
    if (!D.isISO(date)) { errors.push(`Line ${line}: "${date}" isn't a YYYY-MM-DD date.`); return; }
    if (raw == null || raw === 0) { errors.push(`Line ${line}: "${get("amount")}" isn't an amount.`); return; }
    const k = get("kind").toLowerCase(), kind = ci.kind >= 0 && k ? (/^(income|in|credit)$/.test(k) ? "income" : "expense") : raw < 0 ? "expense" : "income";
    const amount = Math.abs(raw), note = text(get("note"), 160), catName = text(get("cat"), 40);
    const key = [date, kind, amount, note].join("|");
    if (seen.has(key)) { skipped++; return; }
    let cat = catName ? m.cats.find((c) => c.kind === kind && c.name.toLowerCase() === catName.toLowerCase()) : null;
    if (catName && !cat) cat = addCat(m, catName, kind);
    addTx(m, { date, kind, amount, cat: cat?.id || "", note }); seen.add(key); added++;
  });
  return { added, skipped, errors };
}

/** A made-up month or two of household money, dated around `today`. Every figure is an example. */
export function sampleMoney(today) {
  const m = emptyMoney(), id = (name) => m.cats.find((c) => c.name === name).id, ym = ymOf(today);
  setBudget(m, id("Groceries"), 450_00); setBudget(m, id("Eating out"), 120_00); setBudget(m, id("Transport"), 150_00); setBudget(m, id("Fun"), 80_00);
  const months = monthList(ym, 6), day = (mo, d) => D.makeISO(+mo.slice(0, 4), +mo.slice(5), Math.min(d, D.daysInMonth(+mo.slice(0, 4), +mo.slice(5))));
  months.forEach((mo, i) => {
    const upTo = (d) => mo < ym || day(mo, d) <= today;
    if (upTo(1)) addTx(m, { date: day(mo, 1), kind: "income", amount: 2850_00, cat: id("Pay"), note: "Pay (example)" });
    if (upTo(2)) addTx(m, { date: day(mo, 2), kind: "expense", amount: 1150_00, cat: id("Housing"), note: "Rent (example)" });
    for (const [d, c] of [[4, 96_40], [11, 88_15], [18, 104_72], [25, 91_30]]) if (upTo(d)) addTx(m, { date: day(mo, d), kind: "expense", amount: c + i * 3_15, cat: id("Groceries"), note: "Weekly shop" });
    if (upTo(9)) addTx(m, { date: day(mo, 9), kind: "expense", amount: 42_00 + (i % 3) * 18_50, cat: id("Eating out"), note: "Dinner out" });
    if (upTo(14)) addTx(m, { date: day(mo, 14), kind: "expense", amount: 62_00, cat: id("Transport"), note: "Bus pass" });
    if (upTo(20) && i % 2) addTx(m, { date: day(mo, 20), kind: "expense", amount: 35_99, cat: id("Fun"), note: "Concert tickets" });
    if (upTo(22) && i === 3) addTx(m, { date: day(mo, 22), kind: "income", amount: 180_00, cat: id("Other income"), note: "Sold the old bike" });
  });
  addBill(m, { title: "Electricity", amount: 74_50, cat: id("Bills & utilities"), start: day(months[0], 15), rule: { unit: "month", n: 1 } });
  addBill(m, { title: "Phone", amount: 25_00, cat: id("Bills & utilities"), start: day(months[0], 8), rule: { unit: "month", n: 1 } });
  addBill(m, { title: "Contents insurance", amount: 96_00, cat: id("Housing"), start: day(months[0], 28), rule: { unit: "month", n: 3 } });
  for (const b of m.bills) { let n = billNext(b); while (n && n < today) { payBill(m, b.id, n); n = billNext(b); } }
  const trip = addGoal(m, { name: "Summer trip", target: 1200_00, by: D.addMonths(today, 7) });
  const fund = addGoal(m, { name: "Rainy-day fund", target: 3000_00 });
  months.forEach((mo) => { if (day(mo, 3) <= today) { addToGoal(m, trip.id, 100_00, day(mo, 3)); addToGoal(m, fund.id, 150_00, day(mo, 3)); } });
  return m;
}
