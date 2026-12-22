// Real World Terminal · the Money window: overview with charts, entries, budgets, bills, savings goals, categories and
// CSV. The sums are in money.js (whole cents). MIT licence.
import * as M from "./money.js";
import * as R from "./recur.js";
import * as D from "./days.js";
import { barChart, shareBars, vizBox } from "./charts.js";

const TABS = [["overview", "Overview"], ["entries", "Entries"], ["budgets", "Budgets"], ["bills", "Bills"], ["goals", "Savings goals"], ["cats", "Categories"]];
export const EVERY = [["month:1", "Every month"], ["week:1", "Every week"], ["week:2", "Every 2 weeks"], ["week:4", "Every 4 weeks"], ["month:2", "Every 2 months"], ["month:3", "Every 3 months"], ["month:6", "Every 6 months"], ["month:12", "Every year"], ["day:1", "Every day"], ["once", "Just once"]];
export function ruleOf(v, start) { if (v === "once") return R.once(start); const [unit, n] = v.split(":"); return { unit, n: Number(n) }; }
export function ruleKey(rule, start) { if (R.isOnce(rule, start)) return "once"; const k = `${rule.unit}:${rule.n}`; return EVERY.some((e) => e[0] === k) && !rule.days ? k : ""; }

export function install(X) {
  const { VIEWS, ACT, CHG, HELP, h, opt, T, ui, toast, field, download, attempt } = X;
  const m = () => X.S.money, $ = (c) => M.fmtCents(c, m().symbol);
  HELP.money = ["Type in what comes in and goes out. Amounts are kept as whole cents, so totals are exact: ten lots of 0.10 make 1.00.",
    "Give spending categories a monthly budget to see how much is left. Bills repeat (monthly, every few weeks, yearly); \"Paid\" logs the spending and moves the bill on, and due bills show in the Calendar and Today.",
    "Charts: point at a bar or tab to it to read its numbers; the same numbers are in the table under each chart.",
    "CSV: export a month or everything; import a CSV with Date (YYYY-MM-DD) and Amount columns (Type, Category and Note are optional). Rows already here are skipped.",
    M.NOT_ADVICE];
  const catOpts = (kind, cur) => m().cats.filter((c) => c.kind === kind).map((c) => opt(c.id, c.name, cur)).join("");
  const monthNav = (u) => `<div class="week-nav"><button class="b ic" data-a="mn-month" data-dir="-1" aria-label="Previous month">‹</button><strong>${h(M.monthLabel(u.ym, true))}</strong><button class="b ic" data-a="mn-month" data-dir="1" aria-label="Next month">›</button>${u.ym !== T().slice(0, 7) ? '<button class="b sm" data-a="mn-month" data-dir="0">This month</button>' : ""}</div>`;
  const addForm = (u) => {
    const t = u.edit ? m().tx.find((x) => x.id === u.edit) : null, kind = t?.kind || u.kind || "expense";
    return `<div class="addbar money-add" role="group" aria-label="${t ? "Edit entry" : "Add an entry"}">
      <input type="date" data-f="mn-date" value="${t?.date || (u.ym === T().slice(0, 7) ? T() : u.ym + "-01")}" aria-label="Date">
      <select data-f="mn-kind" data-c="mn-kind" aria-label="Spending or income">${opt("expense", "Spent", kind)}${opt("income", "Came in", kind)}</select>
      <input type="text" inputmode="decimal" data-f="mn-amt" data-fk="mn-amt" data-enter="mn-add" value="${t ? M.plainCents(t.amount) : ""}" placeholder="0.00" aria-label="Amount">
      <select data-f="mn-cat" aria-label="Category">${catOpts(kind, t?.cat)}</select>
      <input type="text" data-f="mn-note" data-enter="mn-add" value="${h(t?.note || "")}" placeholder="What for? (optional)" aria-label="Note">
      <button class="b go" data-a="mn-add">${t ? "Save" : "Add"}</button>${t ? '<button class="b" data-a="mn-edit" data-id="">Cancel</button>' : ""}</div>`;
  };
  const txRow = (t) => `<tr><td>${h(D.fmt(t.date))}</td><td>${h(M.catOf(m(), t.cat)?.name || "Other")}</td><td>${h(t.note)}${t.bill ? ' <span class="chip">bill</span>' : ""}</td>
    <td class="num ${t.kind === "income" ? "in" : ""}">${t.kind === "income" ? "+" : "−"}${h($(t.amount))}</td><td class="acts-c"><button class="b ic sm" data-a="mn-edit" data-id="${h(t.id)}" aria-label="Edit ${h(t.note || "entry")}">✎</button><button class="b ic sm del" data-a="mn-del" data-id="${h(t.id)}" aria-label="Delete ${h(t.note || "entry")}">×</button></td></tr>`;

  VIEWS.money = () => {
    const u = ui.money, tab = u.tab;
    const aside = `<div class="side-h">Money</div>${TABS.map(([id, l]) => `<button class="pick${tab === id ? " on" : ""}" data-a="mn-tab" data-v="${id}">${l}</button>`).join("")}
      <div class="side-h">Files</div><button class="pick" data-a="mn-csv" data-k="month">Export this month (CSV)</button><button class="pick" data-a="mn-csv" data-k="all">Export everything (CSV)</button>
      <label class="pick" tabindex="0">Import a CSV…<input type="file" accept=".csv,text/csv" data-c="mn-import" hidden></label>
      <p class="small muted" style="margin:10px 2px 0">${h(M.NOT_ADVICE)}</p>`;
    let o = "";
    if (tab === "overview") {
      const tot = M.monthTotals(m(), u.ym), series = M.monthSeries(m(), u.ym, 6), cats = M.categoryTotals(m(), u.ym), bills = M.billsInMonth(m(), u.ym);
      o += monthNav(u) + addForm(u);
      o += `<div class="tiles"><div class="tile"><span>Came in</span><b>${h($(tot.income))}</b></div><div class="tile"><span>Spent</span><b>${h($(tot.expense))}</b></div>
        <div class="tile"><span>${tot.net >= 0 ? "Left over" : "Overspent"}</span><b class="${tot.net < 0 ? "neg" : ""}">${tot.net < 0 ? "▼ " : ""}${h($(Math.abs(tot.net)))}</b></div><div class="tile"><span>Bills due this month</span><b>${h($(bills.total))}</b><small>${bills.count} bill${bills.count === 1 ? "" : "s"}</small></div></div>`;
      const groups = series.map((x) => ({ label: M.monthLabel(x.ym), values: [x.income, x.expense], tip: `${M.monthLabel(x.ym, true)}: came in ${$(x.income)}, spent ${$(x.expense)}, ${x.income - x.expense >= 0 ? "left over" : "overspent"} ${$(Math.abs(x.income - x.expense))}` }));
      o += `<div class="cols2 money-charts"><div class="card"><h3>Six months<span class="muted small">to ${h(M.monthLabel(u.ym, true))}</span></h3>
        ${vizBox(barChart({ groups, series: [{ name: "Came in", cls: "s1" }, { name: "Spent", cls: "s2" }], fmt: (v) => M.fmtCents(v, m().symbol).replace(/\.00$/, ""), title: "Money in and out, last six months", width: 520, height: 210 }), { legend: [{ name: "Came in", cls: "s1" }, { name: "Spent", cls: "s2" }] })}
        <details class="tbl"><summary>Show as a table</summary><table class="grid-t"><tr><th>Month</th><th class="num">Came in</th><th class="num">Spent</th><th class="num">Difference</th></tr>${series.map((x) => `<tr><td>${h(M.monthLabel(x.ym, true))}</td><td class="num">${h($(x.income))}</td><td class="num">${h($(x.expense))}</td><td class="num">${h($(x.income - x.expense))}</td></tr>`).join("")}</table></details></div>
        <div class="card"><h3>Where it went<span class="muted small">${h(M.monthLabel(u.ym, true))}</span></h3>${cats.length ? `<div class="hbars-wrap">${shareBars(cats.map((c) => ({ label: c.name, value: c.cents, text: `${$(c.cents)} · ${M.pct(c.cents, tot.expense)}%`, cls: "s2" })), "Spending by category")}<div class="viz-read" aria-live="polite" data-hint="Each bar is a share of this month's spending.">Each bar is a share of this month's spending.</div></div>` : '<div class="empty">No spending logged this month.</div>'}</div></div>`;
      const bp = M.budgetProgress(m(), u.ym);
      if (bp.length) o += `<div class="card" style="margin-top:10px"><h3>Budgets<button class="b sm" data-a="mn-tab" data-v="budgets">Edit budgets</button></h3>${bp.map(meter).join("")}</div>`;
      const due = M.billsDue(m(), T(), D.addDays(T(), 14));
      o += `<div class="card" style="margin-top:10px"><h3>Bills in the next two weeks<button class="b sm" data-a="mn-tab" data-v="bills">All bills</button></h3>${due.length ? `<ul class="ticks">${due.map((x) => `<li><span class="grow"><span class="what">${h(x.bill.title)}</span> <span class="note-line">${h($(x.bill.amount))}</span></span><span class="small ${x.date < T() ? "late-t" : "muted"}">${x.date < T() ? "⚠ overdue since " : ""}${h(D.fmtDay(x.date))}</span>${x.date === M.billNext(x.bill) ? `<button class="b sm go" data-a="mn-pay" data-id="${h(x.bill.id)}">Paid</button>` : ""}</li>`).join("")}</ul>` : '<div class="empty">No bills due.</div>'}</div>`;
    } else if (tab === "entries") {
      const list = M.txIn(m(), u.ym);
      o += monthNav(u) + addForm(u) + (list.length ? `<table class="grid-t tx"><tr><th>Date</th><th>Category</th><th>Note</th><th class="num">Amount</th><th><span class="sr-only">Actions</span></th></tr>${list.map(txRow).join("")}</table>` : '<div class="empty">Nothing logged this month.</div>');
    } else if (tab === "budgets") {
      o += monthNav(u) + `<p class="small muted">A monthly limit per spending category (0 = no budget). Progress is for ${h(M.monthLabel(u.ym, true))}.</p><table class="grid-t"><tr><th>Category</th><th>Budget a month</th><th>This month</th></tr>`;
      const bp = new Map(M.budgetProgress(m(), u.ym).map((b) => [b.cat, b]));
      for (const c of m().cats.filter((x) => x.kind === "expense")) o += `<tr><td>${h(c.name)}</td><td><input type="text" inputmode="decimal" value="${c.budget ? M.plainCents(c.budget) : ""}" placeholder="none" data-c="mn-budget" data-id="${h(c.id)}" style="width:100px" aria-label="Budget for ${h(c.name)}"></td><td>${bp.has(c.id) ? meter(bp.get(c.id)) : '<span class="muted small">no budget</span>'}</td></tr>`;
      o += "</table>";
    } else if (tab === "bills") {
      o += `<div class="card"><h3>Add a bill</h3><div class="row"><input class="grow" type="text" data-f="bl-title" placeholder="Name (Rent, Phone…)" aria-label="Bill name"><input type="text" inputmode="decimal" data-f="bl-amt" placeholder="0.00" style="width:90px" aria-label="Amount">
        <select data-f="bl-cat" style="width:150px" aria-label="Category">${catOpts("expense", "")}</select></div>
        <div class="row" style="margin-top:6px"><label class="lbl"><span>First due</span><input type="date" data-f="bl-start" value="${T()}"></label><label class="lbl"><span>Repeats</span><select data-f="bl-every">${EVERY.map(([v, l]) => opt(v, l, "month:1")).join("")}</select></label>
        <label class="check" style="margin-top:14px"><input type="checkbox" data-f="bl-log" checked> "Paid" logs it as spending</label><button class="b go" data-a="mn-bill-add" style="margin-top:14px">Add bill</button></div></div>`;
      if (!m().bills.length) o += '<div class="empty">No bills yet.</div>';
      for (const b of [...m().bills].sort((a, b2) => String(M.billNext(a) || "9").localeCompare(String(M.billNext(b2) || "9")))) {
        const next = M.billNext(b), late = next && next < T();
        o += `<div class="bill-row"><div class="grow"><strong>${h(b.title)}</strong> <span class="chip">${h($(b.amount))}</span><div class="small muted">${h(R.describe(b.rule, b.start))} · ${h(M.catOf(m(), b.cat)?.name || "no category")}${b.paid.length ? ` · last paid ${h(D.fmt(b.paid[b.paid.length - 1].on, true))}` : ""}</div></div>
          <span class="small ${late ? "late-t" : "muted"}">${next ? `${late ? "⚠ overdue: " : "next "}${h(D.fmtDay(next))}` : "ended"}</span>
          ${next ? `<button class="b sm go" data-a="mn-pay" data-id="${h(b.id)}">Paid</button>` : ""}${b.paid.length ? `<button class="b sm" data-a="mn-unpay" data-id="${h(b.id)}">Undo paid</button>` : ""}<button class="b ic sm del" data-a="mn-bill-del" data-id="${h(b.id)}" aria-label="Delete ${h(b.title)}">×</button></div>`;
      }
    } else if (tab === "goals") {
      o += `<div class="card"><h3>New savings goal</h3><div class="row"><input class="grow" type="text" data-f="gl-name" placeholder="What for? (A trip, a new bike…)" aria-label="Goal"><input type="text" inputmode="decimal" data-f="gl-target" placeholder="Target 0.00" style="width:110px" aria-label="Target amount">
        <label class="lbl"><span>By (optional)</span><input type="date" data-f="gl-by"></label><button class="b go" data-a="mn-goal-add" style="margin-top:14px">Add goal</button></div></div>`;
      if (!m().goals.length) o += '<div class="empty">No goals yet.</div>';
      for (const g of m().goals) {
        const p = M.goalProgress(g, T());
        o += `<div class="card goal"><h3>${h(g.name)}<span class="muted small">${p.done ? "✓ reached" : g.by ? `by ${h(D.fmt(g.by, true))}` : "no date"}</span></h3>
          <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.pct}" aria-label="${h(g.name)}: ${p.pct}% saved"><i style="width:${p.pct}%"></i></div>
          <div class="small">${h($(g.saved))} of ${h($(g.target))} (${p.pct}%)${p.done ? "" : ` · ${h($(p.left))} to go`}${p.perMonth != null ? ` · about ${h($(p.perMonth))} a month for ${p.months} month${p.months === 1 ? "" : "s"}` : ""}</div>
          <div class="row" style="margin-top:6px"><input type="text" inputmode="decimal" data-f="gl-amt-${h(g.id)}" placeholder="0.00" style="width:90px" aria-label="Amount for ${h(g.name)}"><button class="b sm go" data-a="mn-goal-in" data-id="${h(g.id)}">Put in</button><button class="b sm" data-a="mn-goal-out" data-id="${h(g.id)}">Take out</button><span class="grow"></span><button class="b sm del" data-a="mn-goal-del" data-id="${h(g.id)}">Delete goal</button></div></div>`;
      }
    } else {
      o += `<div class="row"><input class="grow" type="text" data-f="ct-name" data-enter="mn-cat-add" placeholder="New category…" aria-label="Category name"><select data-f="ct-kind" style="width:120px" aria-label="Kind">${opt("expense", "Spending", "")}${opt("income", "Income", "")}</select><button class="b go" data-a="mn-cat-add">Add</button></div>
        <div class="cols2" style="margin-top:10px">${["expense", "income"].map((k) => `<div><div class="side-h">${k === "expense" ? "Spending" : "Income"}</div><ul class="ticks">${m().cats.filter((c) => c.kind === k).map((c) => `<li><span class="grow">${h(c.name)}</span><span class="small muted">${m().tx.filter((t) => t.cat === c.id).length} entries</span></li>`).join("")}</ul></div>`).join("")}</div>
        <label class="lbl" style="margin-top:10px;max-width:160px"><span>Currency sign</span><input type="text" maxlength="4" value="${h(m().symbol)}" data-c="mn-symbol"></label>`;
    }
    return { split: true, aside, main: o };
  };
  function meter(b) {
    const w = Math.min(100, b.pct);
    return `<div class="budget"><div class="row"><span class="grow">${h(b.name)}</span><span class="small">${h($(b.spent))} of ${h($(b.budget))} · ${b.over ? `<b class="late-t">⚠ over by ${h($(-b.left))}</b>` : `${h($(b.left))} left`}</span></div>
      <div class="meter${b.over ? " over" : ""}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${b.pct}" aria-label="${h(b.name)}: ${b.pct}% of budget"><i style="width:${w}%"></i></div></div>`;
  }
  ACT["mn-tab"] = (b) => { ui.money.tab = b.dataset.v; ui.money.edit = null; X.paint("money"); };
  ACT["mn-month"] = (b) => { const d = Number(b.dataset.dir); ui.money.ym = d === 0 ? T().slice(0, 7) : D.addMonths(ui.money.ym + "-01", d).slice(0, 7); X.paint("money"); };
  CHG["mn-kind"] = (el) => { ui.money.kind = el.value; const c = field(el, "mn-cat"); c.innerHTML = catOpts(el.value, ""); };
  ACT["mn-edit"] = (b) => { ui.money.edit = b.dataset.id || null; X.paint("money"); };
  ACT["mn-add"] = (b) => {
    const v = { date: field(b, "mn-date").value, kind: field(b, "mn-kind").value, amount: field(b, "mn-amt").value, cat: field(b, "mn-cat").value, note: field(b, "mn-note").value };
    const id = ui.money.edit;
    if (attempt(id ? "Saved." : null, () => (id ? M.updateTx(m(), id, v) : M.addTx(m(), v)))) {
      if (!id) toast(`Logged ${v.kind === "income" ? "income" : "spending"} of ${$(M.parseCents(v.amount))}.`);
      ui.money.edit = null; ui.money.ym = v.date.slice(0, 7); X.paint("money"); X.els.get("money")?.querySelector('[data-fk="mn-amt"]')?.focus();
    }
  };
  ACT["mn-del"] = (b) => { const t = m().tx.find((x) => x.id === b.dataset.id); X.undoable(`Deleted ${$(t.amount)} ${t.note}.`, () => M.removeTx(m(), t.id)); };
  CHG["mn-budget"] = (el) => { const c = el.value.trim() === "" ? 0 : M.parseCents(el.value); if (c == null) { toast("Type an amount like 250, or leave it empty."); return; } attempt(null, () => M.setBudget(m(), el.dataset.id, c)); };
  ACT["mn-bill-add"] = (b) => {
    const start = field(b, "bl-start").value;
    attempt("Added the bill. It shows in the Calendar.", () => M.addBill(m(), { title: field(b, "bl-title").value, amount: field(b, "bl-amt").value, cat: field(b, "bl-cat").value, start, rule: ruleOf(field(b, "bl-every").value, start), autoLog: field(b, "bl-log").checked }));
  };
  ACT["mn-pay"] = (b) => { const bill = m().bills.find((x) => x.id === b.dataset.id); attempt((next) => `${bill.title} paid${bill.autoLog ? " and logged" : ""}. ${next ? "Next due " + D.fmtDay(next) + "." : "That was the last one."}`, () => M.payBill(m(), bill.id, T())); };
  ACT["mn-unpay"] = (b) => attempt("Took back the last payment.", () => M.undoPay(m(), b.dataset.id));
  ACT["mn-bill-del"] = (b) => { const bill = m().bills.find((x) => x.id === b.dataset.id); X.undoable(`Deleted the bill "${bill.title}" (payments already logged stay).`, () => M.removeBill(m(), bill.id)); };
  ACT["mn-goal-add"] = (b) => attempt("Added the goal.", () => M.addGoal(m(), { name: field(b, "gl-name").value, target: field(b, "gl-target").value, by: field(b, "gl-by").value }));
  const goalMove = (b, sign) => { const c = M.parseCents(field(b, "gl-amt-" + b.dataset.id).value); if (!c || c < 0) { toast("Type an amount, like 25."); return; } attempt(sign > 0 ? `Put ${$(c)} in.` : `Took ${$(c)} out.`, () => M.addToGoal(m(), b.dataset.id, sign * c, T())); };
  ACT["mn-goal-in"] = (b) => goalMove(b, 1);
  ACT["mn-goal-out"] = (b) => goalMove(b, -1);
  ACT["mn-goal-del"] = (b) => { const g = m().goals.find((x) => x.id === b.dataset.id); X.undoable(`Deleted "${g.name}".`, () => M.removeGoal(m(), g.id)); };
  ACT["mn-cat-add"] = (b) => attempt("Added the category.", () => M.addCat(m(), field(b, "ct-name").value, field(b, "ct-kind").value));
  CHG["mn-symbol"] = (el) => { m().symbol = el.value.trim().slice(0, 4) || "$"; X.commit(); };
  ACT["mn-csv"] = (b) => { const all = b.dataset.k === "all"; download(all ? "money-all.csv" : `money-${ui.money.ym}.csv`, M.txCSV(m(), all ? m().tx : M.txIn(m(), ui.money.ym)), "text/csv"); };
  CHG["mn-import"] = async (el) => {
    const f = el.files[0]; el.value = ""; if (!f) return;
    const txt = await f.text(); let r;
    attempt(null, () => { r = M.importCSV(m(), txt); });
    if (r) toast(`Imported ${r.added} entr${r.added === 1 ? "y" : "ies"}${r.skipped ? `, ${r.skipped} already here` : ""}${r.errors.length ? `. ${r.errors.length} line${r.errors.length > 1 ? "s" : ""} skipped: ${r.errors[0]}` : "."}`);
  };
  X.MORE_GO.money = (hit) => { const t = m().tx.find((x) => x.id === hit.id); if (t) { ui.money.tab = "entries"; ui.money.ym = t.date.slice(0, 7); } else if (m().bills.some((b) => b.id === hit.id)) ui.money.tab = "bills"; else ui.money.tab = "goals"; };
}
