// Real World Terminal · the Pets window (from the Habitat prototype): profiles with photos, "fed today?", enclosure
// readings against your own targets, a weight log with a chart and a table, vet visits, medications, vaccinations,
// repeating reminders and a printable pet-sitter sheet. The rules are in pets.js; it ships no care data. MIT licence.
import * as P from "./pets.js";
import * as R from "./recur.js";
import * as D from "./days.js";
import { esc } from "./core.js";
import { lineChart, vizBox } from "./charts.js";
import { EVERY, ruleOf } from "./win-money.js";

const TABS = [["profile", "Profile"], ["feeding", "Feeding"], ["habitat", "Habitat log"], ["weight", "Weight"], ["health", "Vet & meds"], ["reminders", "Reminders"]];
const KIND_ICON = { cat: "🐈", dog: "🐕", lizard: "🦎", snake: "🐍", turtle: "🐢", fish: "🐟", bird: "🐦", rodent: "🐹", rabbit: "🐇", frog: "🐸", insect: "🐞", other: "🐾" };
const STATE = { ok: "✓ in range", low: "▼ low", high: "▲ high", none: "– no target" };

export function install(X) {
  const { VIEWS, ACT, CHG, HELP, h, opt, T, ui, toast, field, attempt } = X;
  const hh = () => X.S.pets, nowHHMM = () => D.nowHHMM();
  const doP = (msg, fn) => attempt(msg, () => { const r = fn(hh()); hh().modified = new Date().toISOString(); return r; });
  HELP.pets = ["Each pet has a profile (and a photo if you like), feeding schedules with a \"fed today?\" tick, an enclosure or tank log checked against your own target ranges, a weight log, vet visits, medications, vaccinations and reminders.",
    "\"Everyone\" shows every feeding due today and every reminder that's due, for all your pets. Reminders and vaccination due dates show in the Calendar and Today.",
    "Marking a late repeating reminder done clears every missed repeat up to today (one tick, not ten). Done early clears only the next one.",
    "The sitter sheet prints a page per pet: contacts, notes, a two-week feeding grid, your targets with the last reading, current medications and what's due.",
    P.NO_ADVICE];
  const pet = () => P.petOf(hh(), ui.pets.pet);
  const thumb = (p, cls = "thumb") => (p.photo ? `<img class="${cls}" src="${h(p.photo)}" alt="">` : `<span class="${cls} ph" aria-hidden="true">${KIND_ICON[p.kind] || "🐾"}</span>`);
  const ruleSelect = (name, cur = "day:1") => `<select data-f="${name}" aria-label="Repeats">${[["day:1", "Every day"], ["day:2", "Every 2 days"], ["day:3", "Every 3 days"], ...EVERY.filter((e) => e[0] !== "day:1")].map(([v, l]) => opt(v, l, cur)).join("")}</select>`;
  const remRow = (x, t) => `<li><span class="grow"><span class="what">${x.pet ? h(x.pet.name) + ": " : ""}${h(x.rem.title)}</span> <span class="note-line">${h(R.describe(x.rem.rule, x.rem.start))}</span></span>
    <span class="small ${x.due < t ? "late-t" : "muted"}">${x.due < t ? `⚠ ${x.late} day${x.late === 1 ? "" : "s"} late` : x.due === t ? "today" : h(D.fmtDay(x.due))}</span>
    <button class="b sm go" data-a="pt-rem-done" data-id="${h(x.rem.id)}">Done</button><button class="b sm" data-a="pt-rem-skip" data-id="${h(x.rem.id)}">Skip</button>${x.rem.done.length ? `<button class="b sm" data-a="pt-rem-undo" data-id="${h(x.rem.id)}">Undo</button>` : ""}<button class="b ic sm del" data-a="pt-rem-del" data-id="${h(x.rem.id)}" aria-label="Delete ${h(x.rem.title)}">×</button></li>`;
  const buckets = (b, t) => ["overdue", "today", "week", "later"].map((k) => (b[k].length ? `<div class="group-h">${{ overdue: "Overdue", today: "Today", week: "This week", later: "Later" }[k]}<span class="line"></span></div><ul class="ticks">${b[k].map((x) => remRow(x, t)).join("")}</ul>` : "")).join("");

  VIEWS.pets = () => {
    const u = ui.pets, h0 = hh(), t = T();
    if (u.pet && u.pet !== "__new" && !pet()) u.pet = null;
    const damaged = X.S.damaged?.pets;
    const aside = `<button class="pick${!u.pet ? " on" : ""}" data-a="pt-pick" data-id="">🏠 Everyone</button>${h0.pets.map((p) => `<button class="pick pet-pick${u.pet === p.id ? " on" : ""}" data-a="pt-pick" data-id="${h(p.id)}">${thumb(p)}<span>${h(p.name)}</span></button>`).join("")}
      <button class="b sm" data-a="pt-pick" data-id="__new" style="margin-top:6px" ${h0.pets.length >= P.LIMITS.pets ? "disabled" : ""}>+ Add a pet</button>
      <p class="small muted" style="margin:12px 2px 0">${h(P.NO_ADVICE)}</p>`;
    let o = damaged ? `<div class="helpbox">A saved pets record couldn't be read (${h(damaged.problem)}). It was set aside, not deleted. <button class="b sm" data-a="pt-damaged">Download it</button></div>` : "";
    if (h0.example) o += `<p class="small muted" style="margin:0 0 6px">The example pets, clinic, doses and targets are made up. Real targets and doses come from your vet.</p>`;
    if (!u.pet) {
      const day = u.day || t, feeds = P.feedsOn(h0, day), other = h0.feeds.filter((f) => !feeds.some((x) => x.feed.id === f.id));
      o += `<div class="card"><h3>Fed ${day === t ? "today" : "on " + h(D.fmtDay(day))}?<span class="row" style="gap:3px"><button class="b ic sm" data-a="pt-day" data-dir="-1" aria-label="Day before" ${D.daysBetween(day, t) >= 60 ? "disabled" : ""}>‹</button><button class="b ic sm" data-a="pt-day" data-dir="1" aria-label="Day after" ${day >= t ? "disabled" : ""}>›</button></span></h3>
        ${feeds.length ? `<ul class="ticks">${feeds.map((x) => `<li class="${x.done ? "done" : ""}"><input type="checkbox" ${x.done ? "checked" : ""} data-c="pt-fed" data-id="${h(x.feed.id)}" data-day="${day}" aria-label="${h(x.pet.name)}: ${h(x.feed.label)} fed"><span class="grow"><span class="what">${h(x.pet.name)}: ${h(x.feed.label)}</span> <span class="note-line">${[x.feed.time, x.feed.food, x.feed.amount].filter(Boolean).map(h).join(" · ")}</span></span>${x.done ? `<span class="small muted">✓ ${h(x.done.time || "fed")}</span>` : ""}</li>`).join("")}</ul>` : '<div class="empty">No feedings scheduled that day.</div>'}
        ${other.length ? `<details><summary class="small">Not scheduled that day (${other.length})</summary><ul class="ticks">${other.map((f) => { const done = P.fedEntry(h0, f.id, day); return `<li><input type="checkbox" ${done ? "checked" : ""} data-c="pt-fed" data-id="${h(f.id)}" data-day="${day}" aria-label="${h(P.petOf(h0, f.pet)?.name)}: ${h(f.label)} fed"><span class="grow">${h(P.petOf(h0, f.pet)?.name)}: ${h(f.label)}</span></li>`; }).join("")}</ul></details>` : ""}</div>`;
      o += `<div class="card" style="margin-top:10px"><h3>Reminders</h3>${buckets(P.dueBuckets(h0, t), t) || '<div class="empty">Nothing due.</div>'}${remForm(null)}</div>`;
      const ow = h0.owner;
      o += `<div class="cols2" style="margin-top:10px"><div class="card"><h3>Contacts for the sitter</h3><div class="form-grid">${[["name", "Your name"], ["phone", "Your phone"], ["vet", "Vet"], ["vetPhone", "Vet's phone"], ["emergency", "Emergency clinic"]].map(([k, l]) => `<label class="lbl"><span>${l}</span><input type="text" value="${h(ow[k])}" data-c="pt-owner" data-k="${k}"></label>`).join("")}
        <label class="lbl wide"><span>Notes for the sitter (keys, wifi, the neighbour…)</span><textarea rows="2" data-c="pt-owner" data-k="notes">${h(ow.notes)}</textarea></label></div></div>
        <div class="card"><h3>Pet-sitter sheet</h3><p class="small" style="margin:0 0 6px">One page per pet: contacts, notes, a two-week feeding grid, your targets with the last reading, current medications and what's due.</p>
        <div class="stack">${h0.pets.map((p) => `<label class="check"><input type="checkbox" data-f="sit-${h(p.id)}" checked> ${h(p.name)}</label>`).join("")}</div><button class="b go" data-a="pt-sitter" style="margin-top:8px" ${h0.pets.length ? "" : "disabled"}>Open the sheet to print</button></div></div>`;
      return { split: true, aside, main: o };
    }
    if (u.pet === "__new") return { split: true, aside, main: o + `<h3 class="win-h">A new pet</h3>` + profileForm(null) };
    const p = pet(), tab = u.tab;
    o += `<div class="pet-head">${thumb(p, "photo")}<div class="grow"><h3 class="win-h">${h(p.name)}</h3><div class="small muted">${[p.species || P.KINDS.find((k) => k[0] === p.kind)?.[1], p.sex, P.ageText(p.born, t)].filter(Boolean).map(h).join(" · ")}</div></div></div>
      <div class="subtabs" role="tablist">${TABS.map(([id, l]) => `<button class="b sm" role="tab" aria-selected="${tab === id}" aria-pressed="${tab === id}" data-a="pt-tab" data-v="${id}">${l}</button>`).join("")}</div>`;
    if (tab === "profile") o += profileForm(p);
    else if (tab === "feeding") o += feedingTab(p, t);
    else if (tab === "habitat") o += habitatTab(p, t);
    else if (tab === "weight") o += weightTab(p);
    else if (tab === "health") o += healthTab(p, t);
    else o += `<div class="card">${buckets(P.dueBuckets(h0, t, p.id), t) || '<div class="empty">No reminders yet.</div>'}${remForm(p)}</div>`;
    return { split: true, aside, main: o };
  };
  function profileForm(p) {
    const v = p || { name: "", kind: "cat", species: "", sex: "", born: "", markings: "", chip: "", sitter: "" };
    return `<div class="card"><div class="form-grid">
      <label class="lbl"><span>Name</span><input type="text" data-f="pp-name" value="${h(v.name)}"></label>
      <label class="lbl"><span>Kind</span><select data-f="pp-kind">${P.KINDS.map(([k, l]) => opt(k, l, v.kind)).join("")}</select></label>
      <label class="lbl"><span>Species or breed</span><input type="text" data-f="pp-species" value="${h(v.species)}"></label>
      <label class="lbl"><span>Sex</span><input type="text" data-f="pp-sex" value="${h(v.sex)}"></label>
      <label class="lbl"><span>Born</span><input type="date" data-f="pp-born" value="${h(v.born || "")}"></label>
      <label class="lbl"><span>Chip or ring number</span><input type="text" data-f="pp-chip" value="${h(v.chip)}"></label>
      <label class="lbl wide"><span>Markings</span><input type="text" data-f="pp-markings" value="${h(v.markings)}"></label>
      <label class="lbl wide"><span>Notes for a sitter</span><textarea rows="3" data-f="pp-sitter">${h(v.sitter)}</textarea></label></div>
      <div class="row" style="margin-top:8px"><button class="b go" data-a="pt-save">${p ? "Save" : "Add pet"}</button>
      ${p ? `<label class="b">${p.photo ? "Change photo" : "Add a photo"}<input type="file" accept="image/*" data-c="pt-photo" hidden></label>${p.photo ? `<button class="b" data-a="pt-photo-del">Remove photo</button>` : ""}<span class="grow"></span><button class="b del" data-a="pt-del">Delete ${h(p.name)}</button>` : ""}</div>
      ${p?.photo ? `<p class="small muted" style="margin:6px 0 0">The photo takes ${Math.round((p.photo.length * 0.75) / 1024)} KB of this browser's storage.</p>` : ""}</div>`;
  }
  function feedingTab(p, t) {
    const h0 = hh(), feeds = h0.feeds.filter((f) => f.pet === p.id);
    let o = feeds.map((f) => {
      const hist = P.feedHistory(h0, f.id, t, 14), done = P.fedEntry(h0, f.id, t), due = R.occursOn(f.rule, f.start, t);
      return `<div class="card feed"><div class="row"><b class="grow">${h(f.label)}${f.time ? ` <span class="note-line">${h(f.time)}</span>` : ""}</b>
        <label class="check" style="margin:0"><input type="checkbox" ${done ? "checked" : ""} data-c="pt-fed" data-id="${h(f.id)}" data-day="${t}"> Fed today${due ? "" : " (not scheduled)"}</label><button class="b ic sm del" data-a="pt-feed-del" data-id="${h(f.id)}" aria-label="Delete ${h(f.label)}">×</button></div>
        <div class="small muted">${[f.food, f.amount, R.describe(f.rule, f.start)].filter(Boolean).map(h).join(" · ")}${f.notes ? " · " + h(f.notes) : ""}</div>
        <div class="strip" role="list" aria-label="Last 14 days">${hist.map((x) => { const st = x.done ? "fed" : x.due ? "miss" : "off", word = x.done ? `fed${x.time ? " at " + x.time : ""}` : x.due ? "scheduled, not ticked" : "not scheduled"; return `<span role="listitem" class="sd ${st}" title="${h(D.fmtDay(x.date))}: ${word}" aria-label="${h(D.fmtDay(x.date))}: ${word}">${x.done ? "✓" : x.due ? "○" : "·"}<small>${+x.date.slice(8)}</small></span>`; }).join("")}</div></div>`;
    }).join("") || '<div class="empty">No feeding schedules yet.</div>';
    o += `<div class="card" style="margin-top:10px"><h3>Add a feeding schedule</h3><div class="row"><input type="text" data-f="fd-label" placeholder="Breakfast" style="width:120px" aria-label="Name"><input class="grow" type="text" data-f="fd-food" placeholder="Food (your usual)" aria-label="Food"><input type="text" data-f="fd-amt" placeholder="Amount" style="width:110px" aria-label="Amount"><input type="time" data-f="fd-time" style="width:100px" aria-label="Time"></div>
      <div class="row" style="margin-top:6px"><label class="lbl"><span>From</span><input type="date" data-f="fd-start" value="${t}"></label><label class="lbl"><span>Repeats</span>${ruleSelect("fd-rule")}</label>
      <span class="daypick" role="group" aria-label="Or on these days each week" style="margin-top:14px">${D.WEEKDAYS.map((d, i) => `<label><input type="checkbox" data-f="fd-day" value="${i}">${d.slice(0, 2)}</label>`).join("")}</span><button class="b go" data-a="pt-feed-add" style="margin-top:14px">Add</button></div>
      <p class="small muted" style="margin:4px 0 0">Pick weekdays for a weekly schedule (for example no Sunday feed); leave them clear to use "Repeats".</p></div>`;
    return o;
  }
  function habitatTab(p, t) {
    const h0 = hh(), params = h0.params.filter((x) => x.pet === p.id), latest = P.latestReadings(h0, p.id), reads = P.readingsOf(h0, p.id);
    let o = `<div class="card"><h3>Your targets<span class="muted small">your own ranges; nothing here knows what's right</span></h3>`;
    o += params.length ? `<table class="grid-t"><tr><th>Measurement</th><th>Target</th><th>Last reading</th><th>State</th><th><span class="sr-only">Actions</span></th></tr>${latest.map((x) => `<tr><td>${h(x.param.name)}</td><td>${h(P.targetText(x.param))}</td><td>${x.value == null ? "–" : `${h(P.fmtNum(x.value))}${x.param.unit ? " " + h(x.param.unit) : ""} <span class="small muted">${h(D.fmt(x.date))}</span>`}</td><td class="st-${x.status.state}" title="${h(x.status.text)}">${STATE[x.status.state]}</td><td><button class="b ic sm del" data-a="pt-param-del" data-id="${h(x.param.id)}" aria-label="Remove ${h(x.param.name)}">×</button></td></tr>`).join("")}</table>` : '<div class="empty">Add the things you measure (warm side, humidity, pH…) and your own low and high targets.</div>';
    o += `<div class="row" style="margin-top:6px"><input class="grow" type="text" data-f="pm-name" placeholder="Measurement (Warm side)" aria-label="Measurement"><input type="text" data-f="pm-unit" placeholder="Unit" style="width:60px" aria-label="Unit"><input type="text" inputmode="decimal" data-f="pm-min" placeholder="Low" style="width:64px" aria-label="Low target"><input type="text" inputmode="decimal" data-f="pm-max" placeholder="High" style="width:64px" aria-label="High target"><button class="b sm" data-a="pt-param-add" ${params.length >= P.LIMITS.params ? "disabled" : ""}>Add</button></div></div>`;
    if (params.length) {
      o += `<div class="card" style="margin-top:10px"><h3>Log a reading</h3><div class="row"><input type="date" data-f="rd-date" value="${t}" style="width:140px" aria-label="Date"><input type="time" data-f="rd-time" value="${nowHHMM()}" style="width:100px" aria-label="Time">${params.map((x) => `<label class="lbl"><span>${h(x.name)}${x.unit ? " (" + h(x.unit) + ")" : ""}</span><input type="text" inputmode="decimal" data-f="rd-${h(x.id)}" style="width:90px"></label>`).join("")}</div>
        <div class="row" style="margin-top:6px"><input class="grow" type="text" data-f="rd-note" placeholder="Note (optional)" aria-label="Note"><button class="b go" data-a="pt-read-add">Log it</button></div></div>`;
      const sel = params.find((x) => x.id === ui.pets.chart) || params[0], st = P.paramStats(h0, sel.id), u0 = sel.unit ? " " + sel.unit : "";
      const pts = reads.filter((r) => r.values[sel.id] != null).map((r) => ({ date: r.date, value: r.values[sel.id], tip: `${D.fmtDay(r.date)}${r.time ? " " + r.time : ""}: ${P.fmtNum(r.values[sel.id])}${u0}, ${P.rangeStatus(r.values[sel.id], sel).text}` }));
      // one point per day on the chart (the latest that day); the table lists every reading
      const byDay = new Map(); for (const q of [...pts].reverse()) byDay.set(q.date, q);
      o += `<div class="card" style="margin-top:10px"><h3><span>Chart: <select data-c="pt-chart" style="width:auto" aria-label="Measurement to chart">${params.map((x) => opt(x.id, x.name, sel.id)).join("")}</select></span><span class="muted small">${st.count ? `${st.count} readings · lowest ${P.fmtNum(st.min)}${h(u0)} · highest ${P.fmtNum(st.max)}${h(u0)} · average ${P.fmtNum(st.mean)}${h(u0)} · ${st.outside} outside your target` : "no readings yet"}</span></h3>
        ${vizBox(lineChart({ points: [...byDay.values()], fmt: (v) => P.fmtNum(v), title: `${sel.name} readings`, band: sel.min != null || sel.max != null ? [sel.min, sel.max] : null }), { hint: "Point at or tab to a reading. The shaded band is your target range." })}</div>`;
      o += reads.length ? `<details class="tbl" open><summary>Readings (${reads.length})</summary><table class="grid-t"><tr><th>Date</th>${params.map((x) => `<th class="num">${h(x.name)}</th>`).join("")}<th>Note</th><th><span class="sr-only">Actions</span></th></tr>${reads.slice(0, 40).map((r) => `<tr><td>${h(D.fmt(r.date, true))}${r.time ? ` <span class="small muted">${h(r.time)}</span>` : ""}</td>${params.map((x) => { const v = r.values[x.id]; if (v == null) return "<td></td>"; const s = P.rangeStatus(v, x).state; return `<td class="num st-${s}">${h(P.fmtNum(v))}${s === "low" || s === "high" ? ` ${STATE[s]}` : ""}</td>`; }).join("")}<td class="small">${h(r.note)}</td><td><button class="b ic sm del" data-a="pt-read-del" data-id="${h(r.id)}" aria-label="Delete the reading of ${h(D.fmt(r.date, true))}">×</button></td></tr>`).join("")}</table></details>` : "";
    }
    return o;
  }
  function weightTab(p) {
    const h0 = hh(), ws = P.weightsOf(h0, p.id), st = P.weightStats(h0, p.id), un = h0.units, f = (g) => P.fmtWeight(g, un);
    let o = `<div class="row"><input type="date" data-f="wt-date" value="${T()}" style="width:140px" aria-label="Date"><input type="text" inputmode="decimal" data-f="wt-val" data-enter="pt-wt-add" placeholder="Weight" style="width:90px" aria-label="Weight">
      <select data-f="wt-unit" style="width:70px" aria-label="Unit">${Object.keys(P.WEIGHT_UNITS).map((k) => opt(k, k, un)).join("")}</select><input class="grow" type="text" data-f="wt-note" placeholder="Note (optional)" aria-label="Note"><button class="b go" data-a="pt-wt-add">Add</button>
      <label class="row small" style="gap:4px">Show in <select data-c="pt-units" style="width:70px">${Object.keys(P.WEIGHT_UNITS).map((k) => opt(k, k, un)).join("")}</select></label></div>`;
    if (st.count) o += `<div class="tiles" style="margin-top:8px"><div class="tile"><span>Latest</span><b>${h(f(st.last.value))}</b><small>${h(D.fmt(st.last.date, true))}</small></div><div class="tile"><span>Since the first</span><b>${st.change >= 0 ? "▲ " : "▼ "}${h(f(Math.abs(st.change)))}</b><small>${st.changePct != null ? `${(Math.round(st.changePct * 10) / 10).toFixed(1)}%` : ""} over ${st.spanDays} days</small></div><div class="tile"><span>Lowest</span><b>${h(f(st.min))}</b></div><div class="tile"><span>Highest</span><b>${h(f(st.max))}</b></div></div>`;
    o += `<div class="card" style="margin-top:10px"><h3>${h(p.name)}'s weight<span class="muted small">in ${h(un)}</span></h3>${vizBox(lineChart({ points: ws.map((w) => ({ date: w.date, value: P.fromGrams(w.grams, un), tip: `${D.fmtDay(w.date)}: ${f(w.grams)}${w.note ? " (" + w.note + ")" : ""}` })), fmt: (v) => P.fmtNum(v), title: `${p.name}'s weight in ${un}` }), { hint: "Point at or tab to a weighing to read it. The change is arithmetic, not a health judgement." })}</div>`;
    o += ws.length ? `<details class="tbl" open><summary>Weighings (${ws.length})</summary><table class="grid-t"><tr><th>Date</th><th class="num">Weight</th><th class="num">Change</th><th>Note</th><th><span class="sr-only">Actions</span></th></tr>${[...ws].reverse().map((w, i, a) => { const prev = a[i + 1]; return `<tr><td>${h(D.fmt(w.date, true))}</td><td class="num">${h(f(w.grams))}</td><td class="num">${prev ? `${w.grams >= prev.grams ? "+" : "−"}${h(f(Math.abs(w.grams - prev.grams)))}` : ""}</td><td class="small">${h(w.note)}</td><td><button class="b ic sm del" data-a="pt-wt-del" data-id="${h(w.id)}" aria-label="Delete the weighing of ${h(D.fmt(w.date, true))}">×</button></td></tr>`; }).join("")}</table></details>` : "";
    return o;
  }
  function healthTab(p, t) {
    const h0 = hh(), meds = P.currentMeds(h0, p.id, t);
    let o = meds.length ? `<div class="helpbox"><b>Current medications:</b> ${meds.map((m) => `${h(m.title)}${m.dose ? ` (${h(m.dose)})` : ""}${m.end ? ` until ${h(D.fmt(m.end, true))}` : ""}`).join("; ")}</div>` : "";
    for (const [kind, label] of [["visit", "Vet visits"], ["medication", "Medications"], ["vaccination", "Vaccinations"]]) {
      const list = P.healthOf(h0, p.id, kind);
      o += `<div class="group-h">${label}<span class="line"></span></div>`;
      o += list.length ? `<ul class="ticks">${list.map((x) => `<li><div class="grow"><span class="what">${h(x.title)}</span> <span class="note-line">${h(D.fmt(x.date, true))}${x.end ? (kind === "vaccination" ? ` · next due ${h(D.fmt(x.end, true))}` : ` to ${h(D.fmt(x.end, true))}`) : ""}${x.who ? " · " + h(x.who) : ""}${x.dose ? " · " + h(x.dose) : ""}${x.cost != null ? " · cost " + h(P.fmtNum(x.cost)) : ""}</span>${x.notes ? `<div class="small muted">${h(x.notes)}</div>` : ""}</div>
        ${kind === "vaccination" && x.end && x.end >= t ? `<button class="b sm" data-a="pt-vac-rem" data-id="${h(x.id)}">Remind me</button>` : ""}<button class="b ic sm del" data-a="pt-h-del" data-id="${h(x.id)}" aria-label="Delete ${h(x.title)}">×</button></li>`).join("")}</ul>` : '<div class="empty small">None yet.</div>';
    }
    o += `<div class="card" style="margin-top:10px"><h3>Add a record</h3><div class="row"><select data-f="hl-kind" style="width:140px" aria-label="Kind">${opt("visit", "Vet visit", "")}${opt("medication", "Medication", "")}${opt("vaccination", "Vaccination", "")}</select><input class="grow" type="text" data-f="hl-title" placeholder="What for / name as on the label" aria-label="Title"></div>
      <div class="row" style="margin-top:6px"><label class="lbl"><span>Date (or start)</span><input type="date" data-f="hl-date" value="${t}"></label><label class="lbl"><span>End, or next due (vaccinations)</span><input type="date" data-f="hl-end"></label>
      <label class="lbl grow"><span>Clinic or given by</span><input type="text" data-f="hl-who"></label><label class="lbl"><span>Dose (as labelled)</span><input type="text" data-f="hl-dose" style="width:130px"></label><label class="lbl"><span>Cost</span><input type="text" inputmode="decimal" data-f="hl-cost" style="width:80px"></label></div>
      <div class="row" style="margin-top:6px"><input class="grow" type="text" data-f="hl-notes" placeholder="What the vet said (notes)" aria-label="Notes"><button class="b go" data-a="pt-h-add">Add</button></div></div>`;
    return o;
  }
  function remForm(p) {
    return `<details style="margin-top:8px"><summary class="small"><b>+ Add a reminder${p ? ` for ${h(p.name)}` : ""}</b></summary><div class="row" style="margin-top:6px"><input class="grow" type="text" data-f="rm-title" placeholder="Flea treatment, clean the tank…" aria-label="Reminder">
      ${p ? `<select data-f="rm-for" style="width:auto" aria-label="For">${opt(p.id, p.name, p.id)}${opt("", "The whole household", p.id)}</select>` : `<select data-f="rm-for" style="width:auto" aria-label="For">${opt("", "The whole household", "")}${hh().pets.map((x) => opt(x.id, x.name, "")).join("")}</select>`}</div>
      <div class="row" style="margin-top:6px"><label class="lbl"><span>First date</span><input type="date" data-f="rm-start" value="${T()}"></label><label class="lbl"><span>Repeats</span>${ruleSelect("rm-rule", "month:1")}</label><label class="lbl"><span>Until (optional)</span><input type="date" data-f="rm-until"></label>
      <input class="grow" type="text" data-f="rm-note" placeholder="Note (product and dose as your vet advised)" aria-label="Note" style="margin-top:14px"><button class="b go" data-a="pt-rem-add" style="margin-top:14px">Add</button></div></details>`;
  }
  // ---------- actions
  ACT["pt-pick"] = (b) => { ui.pets.pet = b.dataset.id || null; if (ui.pets.pet && ui.pets.pet !== "__new") ui.pets.tab ||= "profile"; X.paint("pets"); };
  ACT["pt-tab"] = (b) => { ui.pets.tab = b.dataset.v; X.paint("pets"); };
  ACT["pt-day"] = (b) => { ui.pets.day = D.addDays(ui.pets.day || T(), Number(b.dataset.dir)); if (ui.pets.day > T()) ui.pets.day = T(); X.paint("pets"); };
  CHG["pt-fed"] = (el) => doP(null, (h0) => P.setFed(h0, el.dataset.id, el.dataset.day, el.checked, el.dataset.day === T() ? nowHHMM() : ""));
  CHG["pt-owner"] = (el) => doP(null, (h0) => { h0.owner[el.dataset.k] = String(el.value).slice(0, el.dataset.k === "notes" ? 2000 : 120); });
  ACT["pt-save"] = (b) => {
    const v = { name: field(b, "pp-name").value, kind: field(b, "pp-kind").value, species: field(b, "pp-species").value, sex: field(b, "pp-sex").value, born: field(b, "pp-born").value, chip: field(b, "pp-chip").value, markings: field(b, "pp-markings").value, sitter: field(b, "pp-sitter").value };
    const p = pet(), r = doP(p ? "Saved." : `Added ${v.name.trim()}.`, (h0) => (p ? P.updatePet(h0, p.id, v) : P.addPet(h0, v)));
    if (r && !p) { ui.pets.pet = r.id; ui.pets.tab = "feeding"; X.paint("pets"); }
  };
  ACT["pt-del"] = () => { const p = pet(); X.undoable(`Deleted ${p.name} and their records.`, () => { P.removePet(hh(), p.id); hh().modified = new Date().toISOString(); ui.pets.pet = null; }); };
  CHG["pt-photo"] = async (el) => {
    const f = el.files[0]; el.value = ""; if (!f) return;
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That file isn't a picture this browser can read.")); i.src = URL.createObjectURL(f); });
      const k = Math.min(1, 480 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      let data = c.toDataURL("image/jpeg", 0.82); if (data.length > P.LIMITS.photoChars) data = c.toDataURL("image/jpeg", 0.6);
      doP("Photo saved (shrunk to fit, kept only in this browser).", (h0) => P.updatePet(h0, pet().id, { photo: data }));
    } catch (e) { toast(e.message); }
  };
  ACT["pt-photo-del"] = () => doP("Removed the photo.", (h0) => P.updatePet(h0, pet().id, { photo: "" }));
  ACT["pt-feed-add"] = (b) => {
    const days = X.$$('[data-f="fd-day"]', X.win(b)).filter((x) => x.checked).map((x) => Number(x.value)), start = field(b, "fd-start").value;
    const rule = days.length ? { unit: "week", n: 1, days } : ruleOf(field(b, "fd-rule").value, start);
    doP("Added the feeding.", (h0) => P.addFeed(h0, pet().id, { label: field(b, "fd-label").value, food: field(b, "fd-food").value, amount: field(b, "fd-amt").value, time: field(b, "fd-time").value, start, rule }));
  };
  ACT["pt-feed-del"] = (b) => { const f = hh().feeds.find((x) => x.id === b.dataset.id); X.undoable(`Deleted ${f.label} and its ticks.`, () => { P.removeFeed(hh(), f.id); hh().modified = new Date().toISOString(); }); };
  ACT["pt-param-add"] = (b) => doP(null, (h0) => P.addParam(h0, pet().id, { name: field(b, "pm-name").value, unit: field(b, "pm-unit").value, min: field(b, "pm-min").value, max: field(b, "pm-max").value }));
  ACT["pt-param-del"] = (b) => { const m = hh().params.find((x) => x.id === b.dataset.id); X.undoable(`Removed ${m.name} (and its values).`, () => { P.removeParam(hh(), m.id); hh().modified = new Date().toISOString(); }); };
  ACT["pt-read-add"] = (b) => {
    const values = {}; for (const m of hh().params.filter((x) => x.pet === pet().id)) values[m.id] = field(b, "rd-" + m.id).value;
    const r = doP(null, (h0) => P.addReading(h0, pet().id, { date: field(b, "rd-date").value, time: field(b, "rd-time").value, values, note: field(b, "rd-note").value }));
    if (r) { const off = hh().params.filter((m) => r.values[m.id] != null && ["low", "high"].includes(P.rangeStatus(r.values[m.id], m).state)); toast(off.length ? `Logged. Outside your target: ${off.map((m) => `${m.name} ${P.rangeStatus(r.values[m.id], m).state}`).join(", ")}.` : "Logged. Everything is within your targets."); }
  };
  ACT["pt-read-del"] = (b) => doP("Deleted the reading.", (h0) => P.removeReading(h0, b.dataset.id));
  CHG["pt-chart"] = (el) => { ui.pets.chart = el.value; X.paint("pets"); };
  ACT["pt-wt-add"] = (b) => doP("Added the weighing.", (h0) => P.addWeight(h0, pet().id, { date: field(b, "wt-date").value, value: field(b, "wt-val").value, unit: field(b, "wt-unit").value, note: field(b, "wt-note").value }));
  ACT["pt-wt-del"] = (b) => doP("Deleted the weighing.", (h0) => P.removeWeight(h0, b.dataset.id));
  CHG["pt-units"] = (el) => doP(null, (h0) => { h0.units = el.value in P.WEIGHT_UNITS ? el.value : "g"; });
  ACT["pt-h-add"] = (b) => doP("Added the record.", (h0) => P.addHealth(h0, pet().id, { kind: field(b, "hl-kind").value, title: field(b, "hl-title").value, date: field(b, "hl-date").value, end: field(b, "hl-end").value, who: field(b, "hl-who").value, dose: field(b, "hl-dose").value, cost: field(b, "hl-cost").value, notes: field(b, "hl-notes").value }));
  ACT["pt-h-del"] = (b) => doP("Deleted the record.", (h0) => P.removeHealth(h0, b.dataset.id));
  ACT["pt-vac-rem"] = (b) => { const x = hh().health.find((y) => y.id === b.dataset.id); doP(`Reminder set for ${D.fmtDay(x.end)}. It shows in the Calendar.`, (h0) => P.addReminder(h0, x.pet, { title: `${x.title} due`, start: x.end, rule: R.once(x.end), note: x.who ? `At ${x.who}` : "" })); };
  ACT["pt-rem-add"] = (b) => { const start = field(b, "rm-start").value, rule = ruleOf(field(b, "rm-rule").value, start), until = field(b, "rm-until").value; if (until && !R.isOnce(rule, start)) rule.until = until; doP("Added the reminder.", (h0) => P.addReminder(h0, field(b, "rm-for").value || null, { title: field(b, "rm-title").value, start, rule, note: field(b, "rm-note").value })); };
  ACT["pt-rem-done"] = (b) => doP((next) => `Done.${next ? " Next: " + D.fmtDay(next) + "." : " That was the last one."}`, (h0) => P.completeReminder(h0, b.dataset.id, T()));
  ACT["pt-rem-skip"] = (b) => doP((next) => `Skipped.${next ? " Next: " + D.fmtDay(next) + "." : ""}`, (h0) => P.completeReminder(h0, b.dataset.id, T(), true));
  ACT["pt-rem-undo"] = (b) => doP("Took back the last tick.", (h0) => P.undoComplete(h0, b.dataset.id));
  ACT["pt-rem-del"] = (b) => { const r = hh().reminders.find((x) => x.id === b.dataset.id); X.undoable(`Deleted "${r.title}".`, () => { P.removeReminder(hh(), r.id); hh().modified = new Date().toISOString(); }); };
  ACT["pt-damaged"] = () => X.download("pets-set-aside.json", JSON.stringify(X.S.damaged.pets, null, 1), "application/json");
  ACT["pt-sitter"] = (b) => {
    const ids = hh().pets.filter((p) => field(b, "sit-" + p.id)?.checked).map((p) => p.id);
    if (!ids.length) { toast("Tick at least one pet."); return; }
    X.printPage(sitterHtml(hh(), ids, T()));
  };
  X.MORE_GO.pets = (hit) => { const id = hit.id; const p = hh().pets.find((x) => x.id === id); ui.pets.pet = p ? p.id : null; ui.pets.tab = p ? "profile" : "reminders"; if (!p && id) ui.pets.pet = hh().pets.some((x) => x.id === id) ? id : null; };
}

/** The printable sitter sheet: one page per pet, from the owner's own records. */
export function sitterHtml(h, ids, today) {
  const e = esc, o = h.owner;
  let b = "";
  for (const id of ids) {
    const s = P.sitterSheet(h, id, today), p = s.pet;
    b += `<section class="page"><h1>${e(p.name)}</h1><div class="meta">${[p.species, p.sex, s.age, p.markings, p.chip && "chip " + p.chip].filter(Boolean).map(e).join(" · ")}</div>
      <h2>Contacts</h2><table><tr><th>Owner</th><td>${e(o.name)} ${e(o.phone)}</td></tr><tr><th>Vet</th><td>${e(o.vet)} ${e(o.vetPhone)}</td></tr><tr><th>Emergency</th><td>${e(o.emergency)}</td></tr></table>
      ${o.notes ? `<p>${e(o.notes)}</p>` : ""}${p.sitter ? `<h2>About ${e(p.name)}</h2><p>${e(p.sitter)}</p>` : ""}
      <h2>Feeding (tick when done)</h2>${s.feeds.length ? `<table><tr><th>Feeding</th>${s.days.map((d) => `<th>${e(D.WEEKDAYS[D.weekday(d)].slice(0, 2))}<br>${+d.slice(8)}</th>`).join("")}</tr>${s.feeds.map((f) => `<tr><td><b>${e(f.label)}</b> ${e(f.time)}<br><small>${e([f.food, f.amount].filter(Boolean).join(", "))}</small></td>${f.days.map((on) => `<td>${on ? '<span class="box"></span>' : ""}</td>`).join("")}</tr>`).join("")}</table>` : "<p>No feeding schedule.</p>"}
      ${s.targets.length ? `<h2>Your targets</h2><table><tr><th>Measurement</th><th>Target</th><th>Last reading</th></tr>${s.targets.map((x) => `<tr><td>${e(x.name)}</td><td>${e(x.target)}</td><td>${e(x.last)} ${x.lastDate ? `<small>(${e(D.fmt(x.lastDate, true))}, ${e(x.status.text)})</small>` : ""}</td></tr>`).join("")}</table>` : ""}
      ${s.meds.length ? `<h2>Current medications</h2><ul>${s.meds.map((m) => `<li>${e(m.title)}${m.dose ? ": " + e(m.dose) : ""}${m.end ? ` (until ${e(D.fmt(m.end, true))})` : ""}</li>`).join("")}</ul>` : ""}
      ${s.upcoming.length ? `<h2>Due in the next two weeks</h2><ul>${s.upcoming.map((x) => `<li><span class="box"></span>${e(D.fmtDay(x.due))}: ${e(x.rem.title)}</li>`).join("")}</ul>` : ""}
      <p class="meta">${e(P.NO_ADVICE)}</p></section>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>Pet-sitter sheet</title><style>body{font-family:Georgia,'Segoe UI',serif;margin:24px;color:#222}h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:14px 0 4px;border-bottom:1px solid #999}.meta{color:#666;font-size:12px}table{border-collapse:collapse;width:100%;font-size:12.5px}td,th{border:1px solid #888;padding:4px;text-align:left;vertical-align:top}th{background:#eee}.box{display:inline-block;width:12px;height:12px;border:1.5px solid #333;margin-right:6px;vertical-align:-1px}.page{page-break-after:always}.page:last-child{page-break-after:auto}@media print{body{margin:10mm}.noprint{display:none}}</style></head><body><p class="noprint meta">Use your browser's Print (Ctrl+P) to print or save as PDF.</p>${b}</body></html>`;
}
