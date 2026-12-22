// Real World Terminal · the Home window: things you own (warranties, manuals), upkeep that comes round again, the DIY
// job log and preparedness kits. The rules are in home.js. MIT licence.
import * as H from "./home.js";
import * as D from "./days.js";
import * as M from "./money.js";
import * as C from "./core.js";

const TABS = [["overview", "Overview"], ["assets", "Things I own"], ["upkeep", "Upkeep"], ["jobs", "DIY log"], ["kits", "Kits"]];
const WARN = { expired: "⚠ ended", soon: "⏳ ends soon", ok: "✓ covered", none: "" };

export function install(X) {
  const { VIEWS, ACT, HELP, h, opt, T, ui, toast, field, attempt } = X;
  const hm = () => X.S.home, $ = (c) => (c == null ? "" : M.fmtCents(c, X.S.money.symbol));
  HELP.home = ["Things I own: what you have, where it is, when you bought it, the price and when the warranty ends. Warranties ending within 60 days are flagged.",
    "Upkeep is for jobs that come round again (every few days, weeks or months). Mark one done and it is next due one interval after that day. Due jobs show in the Calendar and Today.",
    "The DIY log keeps what you did, what it cost and the materials, with a total per year.",
    "Kits are for emergency or first-aid boxes: what you have, how many you want and use-by dates. Short or out-of-date items can go straight onto a shopping list.",
    "Home doesn't give safety or repair advice: every interval, quantity and date is yours."];
  const roomList = () => `<datalist id="hm-rooms">${[...new Set([...H.ROOMS, ...hm().assets.map((a) => a.room), ...hm().upkeep.map((u) => u.room)].filter(Boolean))].map((r) => `<option value="${h(r)}">`).join("")}</datalist>`;
  const chip = (st) => (st.state === "none" ? "" : `<span class="chip st-${st.state}" title="${h(st.text)}">${WARN[st.state]}</span>`);
  const dueText = (x, t) => (x.due < t ? `<span class="late-t">⚠ ${x.late} day${x.late === 1 ? "" : "s"} overdue</span>` : x.due === t ? "due today" : `due ${h(D.fmtDay(x.due))}`);
  const upRow = (x, t) => `<li><span class="grow"><span class="what">${h(x.up.task)}</span> <span class="note-line">${h(H.everyText(x.up.every))}${x.up.room ? " · " + h(x.up.room) : ""}</span></span><span class="small">${dueText(x, t)}</span><button class="b sm go" data-a="hm-up-done" data-id="${h(x.up.id)}">Done today</button></li>`;

  VIEWS.home = () => {
    const u = ui.home, t = T(), tab = u.tab;
    const b = H.upkeepBuckets(hm(), t), warn = hm().assets.map((a) => ({ a, st: H.warrantyState(a, t) })).filter((x) => x.st.state === "soon" || x.st.state === "expired");
    const aside = `<div class="side-h">Home</div>${TABS.map(([id, l]) => `<button class="pick${tab === id ? " on" : ""}" data-a="hm-tab" data-v="${id}">${l}${id === "upkeep" && b.overdue.length ? `<small>${b.overdue.length} late</small>` : ""}</button>`).join("")}
      <div class="side-h">At a glance</div><p class="small muted" style="margin:0 2px">${hm().assets.length} things (${h($(H.assetsValue(hm())))} paid), ${hm().upkeep.length} upkeep jobs, ${hm().jobs.length} DIY jobs logged, ${hm().kits.length} kits.</p>`;
    let o = "";
    if (tab === "overview") {
      const now = [...b.overdue, ...b.today, ...b.soon];
      o += `<div class="card"><h3>Upkeep due<span class="muted small">this week</span></h3>${now.length ? `<ul class="ticks">${now.map((x) => upRow(x, t)).join("")}</ul>` : '<div class="empty">Nothing due this week.</div>'}</div>`;
      o += `<div class="card" style="margin-top:10px"><h3>Warranties<span class="muted small">ending within 60 days, or ended</span></h3>${warn.length ? `<ul class="ticks">${warn.sort((x, y) => x.st.days - y.st.days).map((x) => `<li><span class="grow what">${h(x.a.name)}</span><span class="small">${h(x.st.text)}</span>${chip(x.st)}</li>`).join("")}</ul>` : '<div class="empty">No warranties ending soon.</div>'}</div>`;
      const need = H.kitShopping(hm(), t), soonItems = hm().kits.flatMap((k) => k.items.map((i) => ({ k, i, s: H.itemState(i, t) }))).filter((x) => x.s.exp === "soon");
      o += `<div class="card" style="margin-top:10px"><h3>Kits<span class="muted small">${hm().kits.filter((k) => H.kitSummary(k, t).ready).length} of ${hm().kits.length} ready</span></h3>
        ${need.length ? `<p class="small" style="margin:0 0 4px">To buy: ${need.map((x) => `${h(x.item.name)} × ${x.qty}${x.item.unit ? " " + h(x.item.unit) : ""} (${h(x.why)})`).join(", ")}.</p><div class="row"><select style="width:auto" data-f="hm-to" aria-label="List">${X.listOptions("")}</select><button class="b go sm" data-a="hm-kit-shop">Put them on the list</button></div>` : '<div class="empty">Every kit has what you want in it.</div>'}
        ${soonItems.length ? `<p class="small muted" style="margin:6px 0 0">Use by soon: ${soonItems.map((x) => `${h(x.i.name)} (${h(D.fmt(x.i.expires, true))})`).join(", ")}.</p>` : ""}</div>`;
    } else if (tab === "assets") {
      const e = u.edit && hm().assets.find((a) => a.id === u.edit);
      o += `<details class="card" ${e || !hm().assets.length ? "open" : ""}><summary><b>${e ? `Edit ${h(e.name)}` : "+ Add a thing you own"}</b></summary><div class="form-grid" style="margin-top:8px">
        <label class="lbl"><span>Name</span><input type="text" data-f="as-name" value="${h(e?.name || "")}" placeholder="Washing machine"></label>
        <label class="lbl"><span>Room</span><input type="text" data-f="as-room" list="hm-rooms" value="${h(e?.room || "")}"></label>
        <label class="lbl"><span>Make and model</span><input type="text" data-f="as-make" value="${h(e?.make || "")}"></label>
        <label class="lbl"><span>Serial number</span><input type="text" data-f="as-serial" value="${h(e?.serial || "")}"></label>
        <label class="lbl"><span>Bought</span><input type="date" data-f="as-bought" value="${h(e?.bought || "")}"></label>
        <label class="lbl"><span>Price</span><input type="text" inputmode="decimal" data-f="as-price" value="${e?.price != null ? M.plainCents(e.price) : ""}" placeholder="0.00"></label>
        <label class="lbl"><span>Warranty ends</span><input type="date" data-f="as-war" value="${h(e?.warrantyEnd || "")}"></label>
        <label class="lbl"><span>Manual (where it is, or its web address)</span><input type="text" data-f="as-manual" value="${h(e?.manual || "")}"></label>
        <label class="lbl wide"><span>Notes</span><textarea rows="2" data-f="as-notes">${h(e?.notes || "")}</textarea></label></div>
        <div class="row" style="margin-top:8px"><button class="b go" data-a="hm-as-save" data-id="${h(e?.id || "")}">${e ? "Save" : "Add"}</button>${e ? '<button class="b" data-a="hm-as-edit" data-id="">Cancel</button>' : ""}</div>${roomList()}</details>`;
      for (const [room, list] of H.assetsByRoom(hm())) {
        o += `<div class="group-h">${h(room)}<span class="line"></span></div><div class="asset-grid">`;
        for (const a of list) {
          const st = H.warrantyState(a, t);
          o += `<div class="card asset"><div class="row"><strong class="grow">${h(a.name)}</strong>${chip(st)}</div><div class="small muted">${[a.make, a.serial && "serial " + a.serial].filter(Boolean).map(h).join(" · ")}</div>
            <div class="small">${a.bought ? `Bought ${h(D.fmt(a.bought, true))}` : ""}${a.price != null ? ` · ${h($(a.price))}` : ""}${a.warrantyEnd ? ` · ${h(st.text)}` : ""}</div>
            ${a.manual ? `<div class="small">Manual: ${h(a.manual)}</div>` : ""}${a.notes ? `<div class="small muted">${h(a.notes)}</div>` : ""}
            <div class="row" style="margin-top:4px"><button class="b sm" data-a="hm-as-edit" data-id="${h(a.id)}">Edit</button><button class="b sm" data-a="hm-as-up" data-id="${h(a.id)}">+ Upkeep for it</button><span class="grow"></span><button class="b ic sm del" data-a="hm-as-del" data-id="${h(a.id)}" aria-label="Delete ${h(a.name)}">×</button></div></div>`;
        }
        o += "</div>";
      }
      if (!hm().assets.length) o += '<div class="empty">Nothing listed yet.</div>';
    } else if (tab === "upkeep") {
      o += `<div class="card"><h3>Add an upkeep job</h3><div class="row"><input class="grow" type="text" data-f="up-task" value="${h(u.upFor ? "Service the " + (hm().assets.find((a) => a.id === u.upFor)?.name || "").toLowerCase() : "")}" placeholder="Clean the dryer filter" aria-label="Job">
        <label class="row small" style="gap:4px">every <input type="number" min="1" max="366" value="1" data-f="up-n" style="width:60px" aria-label="Every how many"></label><select data-f="up-unit" style="width:100px" aria-label="Days, weeks or months">${opt("day", "days", "")}${opt("week", "weeks", "")}${opt("month", "months", "month")}</select></div>
        <div class="row" style="margin-top:6px"><label class="lbl"><span>First due</span><input type="date" data-f="up-start" value="${t}"></label><label class="lbl"><span>Room</span><input type="text" data-f="up-room" list="hm-rooms"></label>
        <label class="lbl grow"><span>For (optional)</span><select data-f="up-asset">${opt("", "Nothing in particular", u.upFor || "")}${hm().assets.map((a) => opt(a.id, a.name, u.upFor || "")).join("")}</select></label><button class="b go" data-a="hm-up-add" style="margin-top:14px">Add</button></div>${roomList()}</div>`;
      for (const [k, label] of [["overdue", "Overdue"], ["today", "Today"], ["soon", "This week"], ["later", "Later"]]) {
        if (!b[k].length) continue;
        o += `<div class="group-h">${label}<span class="line"></span></div><ul class="ticks">`;
        for (const x of b[k]) {
          const last = H.lastDone(x.up), asset = hm().assets.find((a) => a.id === x.up.asset);
          o += `<li class="up-li"><div class="grow"><span class="what">${h(x.up.task)}</span> <span class="note-line">${h(H.everyText(x.up.every))}${asset ? " · " + h(asset.name) : x.up.room ? " · " + h(x.up.room) : ""}</span>
            <div class="small muted">${last ? `last done ${h(D.fmt(last, true))}` : "never done yet"} · ${dueText(x, t)}${x.up.history.length > 1 ? ` · <details class="inline"><summary>history (${x.up.history.length})</summary>${[...x.up.history].reverse().slice(0, 12).map((d) => h(D.fmt(d, true))).join(", ")}</details>` : ""}</div></div>
            <button class="b sm go" data-a="hm-up-done" data-id="${h(x.up.id)}">Done today</button>${last ? `<button class="b sm" data-a="hm-up-undo" data-id="${h(x.up.id)}">Undo</button>` : ""}<button class="b ic sm del" data-a="hm-up-del" data-id="${h(x.up.id)}" aria-label="Delete ${h(x.up.task)}">×</button></li>`;
        }
        o += "</ul>";
      }
      if (!hm().upkeep.length) o += '<div class="empty">No upkeep jobs yet.</div>';
    } else if (tab === "jobs") {
      o += `<div class="card"><h3>Log a job</h3><div class="row"><input type="date" data-f="jb-date" value="${t}" style="width:140px" aria-label="Date"><input class="grow" type="text" data-f="jb-job" placeholder="What did you do?" aria-label="Job">
        <input type="text" data-f="jb-room" list="hm-rooms" placeholder="Room" style="width:120px" aria-label="Room"><input type="text" inputmode="decimal" data-f="jb-cost" placeholder="Cost" style="width:80px" aria-label="Cost"><input type="number" min="0" step="0.5" data-f="jb-hours" placeholder="Hours" style="width:70px" aria-label="Hours"></div>
        <div class="row" style="margin-top:6px"><input class="grow" type="text" data-f="jb-mat" placeholder="Materials (what you used, sizes, where from)" aria-label="Materials"><input class="grow" type="text" data-f="jb-notes" placeholder="Notes for next time" aria-label="Notes"><button class="b go" data-a="hm-job-add">Add</button></div>${roomList()}</div>`;
      const tot = H.jobTotals(hm());
      if (tot.length) o += `<div class="row" style="margin:8px 0">${tot.map((y) => `<span class="chip">${y.year}: ${y.jobs} job${y.jobs === 1 ? "" : "s"}, ${h($(y.cents))}</span>`).join("")}</div>`;
      o += hm().jobs.length ? `<table class="grid-t"><tr><th>Date</th><th>Job</th><th>Materials and notes</th><th class="num">Hours</th><th class="num">Cost</th><th><span class="sr-only">Actions</span></th></tr>${H.jobsSorted(hm()).map((j) => `<tr><td>${h(D.fmt(j.date, true))}</td><td><b>${h(j.job)}</b>${j.room ? `<div class="small muted">${h(j.room)}</div>` : ""}</td><td class="small">${h(j.materials)}${j.notes ? `<div class="muted">${h(j.notes)}</div>` : ""}</td><td class="num">${j.hours ?? ""}</td><td class="num">${h($(j.cost))}</td><td><button class="b ic sm del" data-a="hm-job-del" data-id="${h(j.id)}" aria-label="Delete ${h(j.job)}">×</button></td></tr>`).join("")}</table>` : '<div class="empty">No jobs logged yet.</div>';
    } else {
      o += `<div class="row"><input class="grow" type="text" data-f="kt-name" data-enter="hm-kit-add" placeholder="New kit (Power cut box, Car kit, Grab bag…)" aria-label="Kit name"><button class="b go" data-a="hm-kit-add">Add kit</button></div>`;
      for (const k of hm().kits) {
        const s = H.kitSummary(k, t);
        o += `<div class="card" style="margin-top:10px"><h3>${h(k.name)}<span class="small ${s.ready ? "" : "late-t"}">${s.ready ? "✓ ready" : [s.short && `${s.short} short`, s.expired && `${s.expired} past date`].filter(Boolean).join(", ") || "add items"}${s.soon ? ` · ${s.soon} use by soon` : ""}</span></h3>
          <table class="grid-t kit"><tr><th>Item</th><th class="num">Have</th><th class="num">Want</th><th>Unit</th><th>Use by</th><th>State</th><th><span class="sr-only">Actions</span></th></tr>
          ${k.items.map((i) => { const st = H.itemState(i, t); return `<tr><td>${h(i.name)}</td><td class="num"><input type="number" min="0" value="${i.have}" data-c="hm-ki" data-k="have" data-kit="${h(k.id)}" data-id="${h(i.id)}" aria-label="${h(i.name)}: have"></td><td class="num"><input type="number" min="0" value="${i.want}" data-c="hm-ki" data-k="want" data-kit="${h(k.id)}" data-id="${h(i.id)}" aria-label="${h(i.name)}: want"></td><td>${h(i.unit)}</td>
            <td><input type="date" value="${h(i.expires)}" data-c="hm-ki" data-k="expires" data-kit="${h(k.id)}" data-id="${h(i.id)}" aria-label="${h(i.name)}: use by"></td><td class="small">${[st.short ? `<span class="late-t">${st.short} short</span>` : "✓ enough", st.exp === "expired" ? '<span class="late-t">⚠ past date</span>' : st.exp === "soon" ? `⏳ ${st.days} days left` : ""].filter(Boolean).join(" · ")}</td>
            <td><button class="b ic sm del" data-a="hm-ki-del" data-kit="${h(k.id)}" data-id="${h(i.id)}" aria-label="Remove ${h(i.name)}">×</button></td></tr>`; }).join("")}</table>
          <div class="row" style="margin-top:6px"><input class="grow" type="text" data-f="ki-name-${h(k.id)}" placeholder="Add an item…" aria-label="Item for ${h(k.name)}"><input type="number" min="0" data-f="ki-have-${h(k.id)}" placeholder="Have" style="width:70px" aria-label="Have"><input type="number" min="0" data-f="ki-want-${h(k.id)}" placeholder="Want" style="width:70px" aria-label="Want">
            <input type="text" data-f="ki-unit-${h(k.id)}" placeholder="Unit" style="width:60px" aria-label="Unit"><input type="date" data-f="ki-exp-${h(k.id)}" style="width:140px" aria-label="Use by"><button class="b go sm" data-a="hm-ki-add" data-kit="${h(k.id)}">Add</button><button class="b sm del" data-a="hm-kit-del" data-kit="${h(k.id)}">Delete kit</button></div></div>`;
      }
      if (!hm().kits.length) o += '<div class="empty">No kits yet.</div>';
    }
    return { split: true, aside, main: o };
  };
  ACT["hm-tab"] = (b) => { ui.home.tab = b.dataset.v; ui.home.edit = null; ui.home.upFor = ""; X.paint("home"); };
  ACT["hm-as-edit"] = (b) => { ui.home.edit = b.dataset.id || null; X.paint("home"); };
  ACT["hm-as-save"] = (b) => {
    const v = { name: field(b, "as-name").value, room: field(b, "as-room").value, make: field(b, "as-make").value, serial: field(b, "as-serial").value, bought: field(b, "as-bought").value,
      price: field(b, "as-price").value, warrantyEnd: field(b, "as-war").value, manual: field(b, "as-manual").value, notes: field(b, "as-notes").value };
    if (attempt(b.dataset.id ? "Saved." : `Added ${v.name.trim()}.`, () => (b.dataset.id ? H.updateAsset(hm(), b.dataset.id, v) : H.addAsset(hm(), v)))) { ui.home.edit = null; X.paint("home"); }
  };
  ACT["hm-as-del"] = (b) => { const a = hm().assets.find((x) => x.id === b.dataset.id); X.undoable(`Deleted ${a.name}.`, () => H.removeAsset(hm(), a.id)); };
  ACT["hm-as-up"] = (b) => { ui.home.tab = "upkeep"; ui.home.upFor = b.dataset.id; X.paint("home"); };
  ACT["hm-up-add"] = (b) => {
    const a = hm().assets.find((x) => x.id === field(b, "up-asset").value);
    if (attempt("Added. It shows in the Calendar when it's due.", () => H.addUpkeep(hm(), { task: field(b, "up-task").value, every: { n: Number(field(b, "up-n").value), unit: field(b, "up-unit").value }, start: field(b, "up-start").value, room: field(b, "up-room").value || a?.room || "", asset: a?.id || "" }))) { ui.home.upFor = ""; X.paint("home"); }
  };
  ACT["hm-up-done"] = (b) => { const up = hm().upkeep.find((x) => x.id === b.dataset.id); attempt((next) => `${up.task}: done. Next due ${D.fmtDay(next)}.`, () => H.doUpkeep(hm(), up.id, T())); };
  ACT["hm-up-undo"] = (b) => attempt("Took back the last tick.", () => H.undoUpkeep(hm(), b.dataset.id));
  ACT["hm-up-del"] = (b) => { const up = hm().upkeep.find((x) => x.id === b.dataset.id); X.undoable(`Deleted "${up.task}".`, () => H.removeUpkeep(hm(), up.id)); };
  ACT["hm-job-add"] = (b) => attempt("Logged the job.", () => H.addJob(hm(), { date: field(b, "jb-date").value, job: field(b, "jb-job").value, room: field(b, "jb-room").value, cost: field(b, "jb-cost").value, hours: field(b, "jb-hours").value, materials: field(b, "jb-mat").value, notes: field(b, "jb-notes").value }));
  ACT["hm-job-del"] = (b) => { const j = hm().jobs.find((x) => x.id === b.dataset.id); X.undoable(`Deleted "${j.job}".`, () => H.removeJob(hm(), j.id)); };
  ACT["hm-kit-add"] = (b) => attempt("Added the kit.", () => H.addKit(hm(), field(b, "kt-name").value));
  ACT["hm-kit-del"] = (b) => { const k = hm().kits.find((x) => x.id === b.dataset.kit); X.undoable(`Deleted "${k.name}".`, () => H.removeKit(hm(), k.id)); };
  ACT["hm-ki-add"] = (b) => { const k = b.dataset.kit; attempt(null, () => H.addKitItem(hm(), k, { name: field(b, "ki-name-" + k).value, have: field(b, "ki-have-" + k).value, want: field(b, "ki-want-" + k).value, unit: field(b, "ki-unit-" + k).value, expires: field(b, "ki-exp-" + k).value })); };
  ACT["hm-ki-del"] = (b) => attempt("Removed.", () => H.removeKitItem(hm(), b.dataset.kit, b.dataset.id));
  X.CHG["hm-ki"] = (el) => attempt(null, () => H.updateKitItem(hm(), el.dataset.kit, el.dataset.id, { [el.dataset.k]: el.value }));
  ACT["hm-kit-shop"] = (b) => {
    const l = X.targetList(field(b, "hm-to").value), need = H.kitShopping(hm(), T()); let n = 0;
    for (const x of need) if (!l.entries.some((e) => !e.done && C.key(e.label) === C.key(x.item.name))) { C.addEntry(l, x.item.name, String(x.qty), x.item.unit, X.brain().category(x.item.name)).notes = "for " + x.kit.name; n++; }
    C.touch(l); X.commit(); toast(n ? `Added ${n} to "${l.title}".` : `They're already on "${l.title}".`);
  };
  X.MORE_GO.home = (hit) => { const id = hit.id; ui.home.tab = hm().assets.some((a) => a.id === id) ? "assets" : hm().upkeep.some((u) => u.id === id) ? "upkeep" : hm().jobs.some((j) => j.id === id) ? "jobs" : "kits"; };
}
