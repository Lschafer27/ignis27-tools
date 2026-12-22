// Real World Terminal · Tasks, Dinner roulette, Links and Writing windows. The rules are in house.js. MIT licence.
import * as X2 from "./house.js";
import * as R from "./recur.js";
import * as D from "./days.js";
import * as C from "./core.js";
import { barChart, vizBox } from "./charts.js";
import { EVERY, ruleOf, ruleKey } from "./win-money.js";

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function install(X) {
  const { VIEWS, ACT, CHG, HELP, h, opt, T, ui, toast, field, attempt } = X;
  const S = () => X.S;
  HELP.tasks = ["One-off jobs with or without a date. Tick one to finish it; a repeating task moves on to its next date instead.",
    "Overdue and today's tasks show on Today, and every dated task shows in the Calendar. \"todo ring the plumber fri\" in the Ctrl+K box adds one.",
    "Chores that take turns between people are in Chores; this is for everything else."];
  HELP.dinner = ["Spin to pick tonight's dinner from your meal ideas and your recipes. It never lands on any of the last three picks (when there are more than three to choose from).",
    "The wheel turns once, smoothly, and stops: no flashing. With reduced motion on (in Settings, or in your computer's settings) it goes straight to the answer.",
    "Add the pick to tonight's dinner in Meals, or open its recipe."];
  HELP.links = ["Your own saved links, grouped. They are only opened when you click one, in a new tab; nothing is fetched or checked in the background, and no icons are downloaded.",
    "Only web addresses (http, https) and email links (mailto) are kept."];
  HELP.writing = ["Log the words you write each day (or type \"wrote 800 words\" in the Ctrl+K box). The streak counts days in a row with any words.",
    "Projects add up the words logged against them towards a target. Submissions keep track of where each piece went, how long it's been out and what came back.",
    "The chart shows the last 14 days with your daily goal as a line; the same numbers are in the table under it."];

  // ======================================================== TASKS
  VIEWS.tasks = () => {
    const t = T(), b = X2.taskBuckets(S().tasks, t);
    let o = `<div class="addbar task-add" role="group" aria-label="Add a task"><input type="text" data-f="tk-title" data-fk="tk-title" data-enter="tk-add" placeholder="What needs doing?" aria-label="Task">
      <input type="date" data-f="tk-due" aria-label="Due date (optional)"><select data-f="tk-rep" aria-label="Repeats">${opt("", "Doesn't repeat", "")}${EVERY.filter((e) => e[0] !== "once").map(([v, l]) => opt(v, l, "")).join("")}</select>
      <label class="check" style="margin:0"><input type="checkbox" data-f="tk-hi"> Important</label><button class="b go" data-a="tk-add">Add</button></div>`;
    const row = (x) => `<li class="${x.done ? "done" : ""}"><input type="checkbox" ${x.done ? "checked" : ""} data-c="tk-tick" data-id="${h(x.id)}" aria-label="${x.done ? "Reopen" : "Done"}: ${h(x.title)}">
      <span class="grow"><span class="what">${x.priority === "high" ? '<b title="Important">! </b>' : ""}${h(x.title)}</span>${x.rule ? ` <span class="note-line">↻ ${h(R.describe(x.rule, x.start || x.due).toLowerCase())}</span>` : ""}</span>
      <span class="small ${!x.done && x.due && x.due < t ? "late-t" : "muted"}">${x.done ? `done ${h(D.fmt(x.doneOn))}` : x.due ? (x.due < t ? "⚠ " : "") + h(D.fmtDay(x.due)) : ""}</span><span class="acts"><button class="b ic sm del" data-a="tk-del" data-id="${h(x.id)}" aria-label="Delete ${h(x.title)}">×</button></span></li>`;
    for (const [k, label] of [["overdue", "Overdue"], ["today", "Today"], ["soon", "Next 7 days"], ["later", "Later"], ["someday", "No date"]]) if (b[k].length) o += `<div class="group-h">${label} (${b[k].length})<span class="line"></span></div><ul class="ticks">${b[k].map(row).join("")}</ul>`;
    if (!S().tasks.some((x) => !x.done)) o += '<div class="empty">Nothing to do. Add a task above.</div>';
    if (b.done.length) o += `<details style="margin-top:10px"><summary class="small">Done (${b.done.length})</summary><ul class="ticks">${b.done.slice(0, 30).map(row).join("")}</ul>${b.done.length ? '<button class="b sm" data-a="tk-clear">Clear done tasks</button>' : ""}</details>`;
    return o;
  };
  ACT["tk-add"] = (b) => {
    const due = field(b, "tk-due").value, rep = field(b, "tk-rep").value;
    if (attempt(null, () => X2.addTask(S().tasks, { title: field(b, "tk-title").value, due, rule: rep ? ruleOf(rep, due) : null, priority: field(b, "tk-hi").checked ? "high" : "" }))) X.els.get("tasks")?.querySelector('[data-fk="tk-title"]')?.focus();
  };
  CHG["tk-tick"] = (el) => { const tk = S().tasks.find((x) => x.id === el.dataset.id); attempt(tk.done ? null : tk.rule ? `Done. Next: ${D.fmtDay(R.after(tk.rule, tk.start || tk.due, tk.due) || tk.due)}.` : "Done.", () => (tk.done ? X2.reopenTask(S().tasks, tk.id) : X2.completeTask(S().tasks, tk.id, T()))); };
  ACT["tk-del"] = (b) => { const tk = S().tasks.find((x) => x.id === b.dataset.id); X.undoable(`Deleted "${tk.title}".`, () => { S().tasks = X2.removeTask(S().tasks, tk.id); }); };
  ACT["tk-clear"] = () => X.undoable("Cleared the done tasks.", () => { S().tasks = S().tasks.filter((x) => !x.done); });
  X.MORE_GO.tasks = () => {};

  // ======================================================== DINNER
  const PAL = ["#f6d2b8", "#cfe3c5", "#f3e2a8", "#cfdcef", "#ead0e6", "#d6ece6", "#f1d3c9", "#e2e0c9"];
  function wheelSvg(items) {
    const n = items.length, r = 120, c = 130;
    if (!n) return "";
    let s = `<svg viewBox="0 0 260 260" class="wheel-svg" aria-hidden="true"><g class="wheel-rot" style="transform:rotate(${ui.dinner.angle}deg)">`;
    items.forEach((it, i) => {
      const a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2, mid = (a0 + a1) / 2;
      const p = (a) => `${(c + r * Math.cos(a)).toFixed(1)},${(c + r * Math.sin(a)).toFixed(1)}`;
      s += n === 1 ? `<circle cx="${c}" cy="${c}" r="${r}" fill="${PAL[0]}" stroke="#3a3a35"/>` : `<path d="M${c},${c}L${p(a0)}A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}Z" fill="${PAL[i % PAL.length]}" stroke="#3a3a35" stroke-width="1"/>`;
      if (n <= 16) { const tx = c + r * 0.6 * Math.cos(mid), ty = c + r * 0.6 * Math.sin(mid), deg = (mid * 180) / Math.PI;
        s += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" transform="rotate(${(deg > 90 && deg < 270 ? deg + 180 : deg).toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)})" text-anchor="middle" dominant-baseline="middle" class="wheel-t">${h(it.name.length > 14 ? it.name.slice(0, 13) + "…" : it.name)}</text>`; }
    });
    return s + `</g><circle cx="${c}" cy="${c}" r="14" fill="#fffdf7" stroke="#3a3a35"/><path d="M${c - 9},4 L${c + 9},4 L${c},24 Z" fill="#b8432f" stroke="#3a3a35"/></svg>`;
  }
  VIEWS.dinner = () => {
    const d = S().dinner, items = X2.wheel(d, S().recipes), u = ui.dinner, res = u.result;
    const r = res && S().recipes.find((x) => x.id === res.recipeId);
    let o = `<div class="dinner"><div class="wheel-box">${items.length ? wheelSvg(items) : '<div class="empty">Add a meal idea to start the wheel.</div>'}
      <button class="b go spin" data-a="dn-spin" ${items.length && !u.spinning ? "" : "disabled"}>${u.spinning ? "Turning…" : "Spin the wheel"}</button></div>
      <div class="stack"><div class="card dn-res" aria-live="polite">${u.spinning ? '<span class="muted">The wheel is turning…</span>' : res ? `<div class="small muted">Tonight</div><div class="dn-pick">${h(res.name)}</div>
        <div class="row">${r ? `<button class="b sm" data-a="go-recipe" data-id="${h(r.id)}">Open the recipe</button>` : ""}<button class="b sm go" data-a="dn-plan">Put it on tonight's dinner</button></div>` : '<span class="muted">What\'s for dinner? Spin to choose.</span>'}</div>
      <div><div class="side-h">On the wheel (${items.length})</div><div class="chips">${d.ideas.map((i) => `<span class="chip">${h(i.name)}<button class="x" data-a="dn-del" data-id="${h(i.id)}" aria-label="Remove ${h(i.name)}">×</button></span>`).join("")}${S().recipes.map((x) => `<span class="chip recipe" title="From your recipes">${h(x.title)}</span>`).join("")}</div>
        <div class="row" style="margin-top:6px"><input class="grow" type="text" data-f="dn-name" data-fk="dn-name" data-enter="dn-add" placeholder="Add a meal idea…" aria-label="Meal idea"><button class="b" data-a="dn-add">Add</button></div>
        <p class="small muted" style="margin:6px 0 0">Recipes from the Recipes app are on the wheel too.</p></div>
      ${d.picks.length ? `<div><div class="side-h">Recent picks</div><div class="small">${[...d.picks].reverse().slice(0, 8).map((p) => `${h(p.name)} <span class="muted">(${h(D.fmt(p.date))})</span>`).join(" · ")}</div></div>` : ""}</div></div>`;
    return o;
  };
  ACT["dn-spin"] = () => {
    const u = ui.dinner;
    let r; if (!attempt(null, () => { r = X2.spin(S().dinner, S().recipes, T()); })) return;
    const n = r.count, seg = 360 / n, target = 360 - (r.index + 0.5) * seg;   // the chosen slice under the pointer at the top
    const calm = !S().settings.motion || reduced(), from = u.angle, turns = calm ? 0 : 3;
    const to = from - (((from % 360) + 360) % 360) + turns * 360 + target;
    u.result = r.choice;
    if (calm) { u.angle = ((target % 360) + 360) % 360; X.paint("dinner"); return; }
    u.spinning = true; X.paint("dinner");
    const g = X.els.get("dinner")?.querySelector(".wheel-rot");
    requestAnimationFrame(() => requestAnimationFrame(() => { if (g) { g.style.transition = "transform 2.6s cubic-bezier(.17,.67,.21,1)"; g.style.transform = `rotate(${to}deg)`; } }));
    setTimeout(() => { u.angle = to % 3600; u.spinning = false; X.paint("dinner"); }, 2700);
  };
  ACT["dn-add"] = (b) => { if (attempt(null, () => X2.addIdea(S().dinner, field(b, "dn-name").value))) X.els.get("dinner")?.querySelector('[data-fk="dn-name"]')?.focus(); };
  ACT["dn-del"] = (b) => { const i = S().dinner.ideas.find((x) => x.id === b.dataset.id); X.undoable(`Took ${i.name} off the wheel.`, () => { S().dinner.ideas = S().dinner.ideas.filter((x) => x !== i); }); };
  ACT["dn-plan"] = () => {
    const res = ui.dinner.result, t = T(), ws = C.weekStart(t); if (!res) return;
    X.undoable(`${res.name} is tonight's dinner in Meals.`, () => { S().meals[ws] ||= { slots: [] }; const r = S().recipes.find((x) => x.id === res.recipeId); C.putMeal(S().meals[ws], t, "dinner", r || null, 0, r ? "" : res.name); });
  };
  X.MORE_GO.dinner = () => {};

  // ======================================================== LINKS
  VIEWS.links = () => {
    const groups = X2.linkGroups(S().links), names = [...new Set(S().links.map((l) => l.group))];
    let o = `<div class="addbar link-add" role="group" aria-label="Add a link"><input type="text" data-f="ln-title" placeholder="Name" aria-label="Name"><input type="text" data-f="ln-url" data-enter="ln-add" placeholder="Web address (example.org/page)" aria-label="Web address" inputmode="url">
      <input type="text" data-f="ln-group" list="ln-groups" placeholder="Group" aria-label="Group"><button class="b go" data-a="ln-add">Add</button></div><datalist id="ln-groups">${names.map((n) => `<option value="${h(n)}">`).join("")}</datalist>`;
    if (!groups.length) o += '<div class="empty">No links yet.</div>';
    for (const g of groups) o += `<div class="group-h">${h(g.group)}<span class="line"></span></div><div class="link-grid">${g.items.map((l) => `<div class="link-tile"><a href="${h(l.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${X.icon("links")}<span><b>${h(l.title)}</b><small>${h(l.url.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</small></span></a><button class="b ic sm del" data-a="ln-del" data-id="${h(l.id)}" aria-label="Delete ${h(l.title)}">×</button></div>`).join("")}</div>`;
    return o + '<p class="small muted" style="margin-top:12px">Links open in a new tab only when you click them. Nothing here is fetched or checked.</p>';
  };
  ACT["ln-add"] = (b) => attempt("Saved the link.", () => X2.addLink(S().links, { title: field(b, "ln-title").value, url: field(b, "ln-url").value, group: field(b, "ln-group").value }));
  ACT["ln-del"] = (b) => { const l = S().links.find((x) => x.id === b.dataset.id); X.undoable(`Deleted "${l.title}".`, () => { S().links = S().links.filter((x) => x !== l); }); };
  X.MORE_GO.links = () => {};

  // ======================================================== WRITING
  VIEWS.writing = () => {
    const w = S().writing, t = T(), today = X2.wordsOn(w, t), streak = X2.writingStreak(w, t), days = X2.lastDays(w, t, 14), sum = X2.subSummary(w);
    const goal = w.goal || 0, svg = barChart({ groups: days.map((d) => ({ label: d.date === t ? "today" : String(+d.date.slice(8)), values: [d.words], tip: `${D.fmtDay(d.date)}: ${d.words.toLocaleString()} words${goal ? d.words >= goal ? " (goal met)" : ` (${(goal - d.words).toLocaleString()} short of ${goal.toLocaleString()})` : ""}` })),
      series: [{ name: "Words", cls: "s1" }], fmt: (v) => v.toLocaleString(), title: "Words written, last 14 days", width: 560, height: 190, ref: goal ? { value: goal, label: `goal ${goal.toLocaleString()}` } : null });
    let o = `<div class="tiles"><div class="tile"><span>Today</span><b>${today.toLocaleString()}</b><small>${goal ? (today >= goal ? "✓ goal met" : `${(goal - today).toLocaleString()} to go`) : "no goal"}</small></div><div class="tile"><span>Streak</span><b>${streak} day${streak === 1 ? "" : "s"}</b></div>
      <div class="tile"><span>Last 14 days</span><b>${days.reduce((s, d) => s + d.words, 0).toLocaleString()}</b></div><div class="tile"><span>Out on submission</span><b>${sum.out}</b><small>${sum.acceptRate != null ? `${sum.acceptRate}% accepted` : ""}</small></div></div>
      <div class="row" style="margin:10px 0"><input type="number" min="1" max="200000" data-f="wr-n" data-fk="wr-n" data-enter="wr-log" placeholder="Words" style="width:100px" aria-label="Words written"><select data-f="wr-p" style="width:auto" aria-label="Project">${opt("", "No project", "")}${w.projects.map((p) => opt(p.id, p.title, "")).join("")}</select>
      <input type="date" data-f="wr-d" value="${t}" style="width:140px" aria-label="Day"><button class="b go" data-a="wr-log">Log words</button><span class="grow"></span><label class="row small" style="gap:4px">Daily goal <input type="number" min="0" max="100000" value="${goal}" data-c="wr-goal" style="width:80px"></label></div>
      <div class="card">${vizBox(svg)}<details class="tbl"><summary>Show as a table</summary><table class="grid-t"><tr><th>Day</th><th class="num">Words</th></tr>${days.map((d) => `<tr><td>${h(D.fmtDay(d.date))}</td><td class="num">${d.words.toLocaleString()}</td></tr>`).join("")}</table></details></div>`;
    o += `<div class="cols2" style="margin-top:10px"><div class="card"><h3>Projects</h3>${w.projects.map((p) => { const n = X2.projectWords(w, p.id), pc = p.target ? Math.min(100, Math.round((n / p.target) * 100)) : 0; return `<div class="budget"><div class="row"><span class="grow"><b>${h(p.title)}</b> <span class="note-line">${h(p.status)}</span></span><span class="small">${n.toLocaleString()}${p.target ? ` of ${p.target.toLocaleString()} (${pc}%)` : " words"}</span></div>${p.target ? `<div class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}" aria-label="${h(p.title)}: ${pc}%"><i style="width:${pc}%"></i></div>` : ""}</div>`; }).join("") || '<div class="empty">No projects yet.</div>'}
      <div class="row" style="margin-top:8px"><input class="grow" type="text" data-f="wp-t" placeholder="New project" aria-label="Project name"><input type="number" min="0" data-f="wp-n" placeholder="Target words" style="width:110px" aria-label="Target words"><button class="b sm" data-a="wr-proj">Add</button></div></div>
      <div class="card"><h3>Submissions<span class="muted small">${sum.total} sent · ${sum.accepted} accepted · ${sum.rejected} declined</span></h3>
      ${w.subs.length ? `<table class="grid-t"><tr><th>Piece</th><th>Where</th><th>Sent</th><th>Status</th></tr>${[...w.subs].sort((a, b) => b.sent.localeCompare(a.sent)).map((s) => `<tr><td>${h(s.piece)}</td><td>${h(s.venue)}</td><td class="small">${h(D.fmt(s.sent, true))}<div class="muted">${X2.daysOut(s, t)} days${s.status === "sent" ? " out" : ""}</div></td><td><select data-c="wr-sub" data-id="${h(s.id)}" aria-label="Status of ${h(s.piece)}">${X2.SUB_STATES.map((st) => opt(st, { sent: "Waiting", accepted: "Accepted", rejected: "Declined", withdrawn: "Withdrawn" }[st], s.status)).join("")}</select></td></tr>`).join("")}</table>` : '<div class="empty">Nothing sent yet.</div>'}
      <div class="row" style="margin-top:8px"><input class="grow" type="text" data-f="ws-p" placeholder="Piece" aria-label="Piece"><input class="grow" type="text" data-f="ws-v" placeholder="Where to" aria-label="Where"><input type="date" data-f="ws-d" value="${t}" style="width:140px" aria-label="Date sent"><button class="b sm" data-a="wr-sub-add">Add</button></div></div></div>`;
    return o;
  };
  ACT["wr-log"] = (b) => { const n = Number(field(b, "wr-n").value); if (attempt(`Logged ${n.toLocaleString()} words.`, () => X2.logWords(S().writing, field(b, "wr-d").value, n, field(b, "wr-p").value))) X.els.get("writing")?.querySelector('[data-fk="wr-n"]')?.focus(); };
  CHG["wr-goal"] = (el) => { S().writing.goal = Math.max(0, Math.round(Number(el.value) || 0)); X.commit(); };
  ACT["wr-proj"] = (b) => attempt("Added the project.", () => X2.addProject(S().writing, { title: field(b, "wp-t").value, target: field(b, "wp-n").value }));
  ACT["wr-sub-add"] = (b) => attempt("Added the submission.", () => X2.addSub(S().writing, { piece: field(b, "ws-p").value, venue: field(b, "ws-v").value, sent: field(b, "ws-d").value }));
  CHG["wr-sub"] = (el) => attempt(null, () => X2.setSubStatus(S().writing, el.dataset.id, el.value, T()));
  X.MORE_GO.writing = () => {};
  void ruleKey;
}
