// Real World Terminal · the Garden window (from the Tilth prototype): beds drawn to size with each plant's spacing,
// crowding and same-family warnings, a sowing / planting-out / harvest timeline from your own frost dates, seed packets,
// a dated journal with harvest totals, seasons and a printable plan. The rules are in garden.js. MIT licence.
import * as G from "./garden.js";
import * as U from "./units.js";
import * as D from "./days.js";
import { esc } from "./core.js";
import { vizBox } from "./charts.js";
import { blankGarden } from "./garden-sample.js";
import { FROST_STATIONS, FROST_SOURCE, stationFrost, stationLabel } from "./garden-frost.js";

const TABS = [["beds", "Beds"], ["sowings", "Sowings"], ["timeline", "Timeline"], ["packets", "Seed packets"], ["journal", "Journal"], ["season", "Season & frost"]];
const MOTIF = { tomato: "#d9573f", pepper: "#e08a2e", lettuce: "#79b84f", carrot: "#e8892f", radish: "#c8485f", bean: "#4f9a4a", pea: "#6fb86a", cucumber: "#3f8a4f", squash: "#d8b23a", kale: "#3d7a5a", onion: "#b58ac7", beet: "#9a3b5a", herb: "#6a9a3a", flower: "#d07ab0" };
const FIT = { fits: "✓", partial: "◐", late: "✗", unknown: "?" };

export function install(X) {
  const { VIEWS, ACT, CHG, HELP, h, opt, T, ui, toast, field, attempt } = X;
  const g = () => X.S.garden, S = () => G.currentSeason(g());
  const doG = (msg, fn) => attempt(msg, () => { const r = fn(g()); g().modified = new Date().toISOString(); return r; });
  HELP.garden = ["Beds are drawn to size. Pick a sowing, then click the soil to place a plant (or type a position under the bed). Each plant is a circle as wide as its spacing.",
    "Two plants are crowded when they're closer than half of one's spacing plus half of the other's and are in the ground on the same days. Plants nearer the edge than half their spacing are flagged too. Same-family plants where that family grew last season are marked.",
    "The timeline works from your own frost dates: first harvest = sowing (or planting out) + days to maturity, and \"fits\" means it starts strictly before your first frost. Nothing here predicts weather.",
    "Starter packets are typical US values (check your own seed packet): spacing and days to maturity from Colorado State University Extension's Vegetable Planting Guide; kale from University of Missouri Extension G6201. Days indoors for tomato (6 weeks) and pepper (8 weeks) sit in CSU's age-of-transplant ranges (5-7 and 6-8 weeks); days of picking and seed counts are round placeholders, not sourced.",
    "Season & frost can fill in the median last-spring and first-autumn 32 °F freeze dates of a NOAA station (NCEI 1991-2020 U.S. Climate Normals). Half of years have a later spring freeze than the median.",
    "The journal keeps dated notes and harvests; totals are by year, crop and unit, never converted between units."];
  const us = () => U.unitSet(g().units), small = (cm) => U.fmtSmall(cm, g().units), big = (cm) => U.fmtBig(cm, g().units);
  const sowName = (pl) => { const pk = G.packetOf(g(), pl.packet); return `${G.packetName(pk)}, ${pk.method === "sets" ? "planted" : "sown"} ${D.fmt(pl.sow)}`; };

  function bedSvg(bed, crowd, rot, interactive = true) {
    const s = S(), u = us(), sel = ui.garden.sel, pad = 2;
    let o = `<svg class="bed-svg" viewBox="${-pad} ${-pad} ${bed.w + pad * 2} ${bed.h + pad * 2}" ${interactive ? `data-a="gd-soil" data-bed="${h(bed.id)}" role="group" aria-label="${h(bed.name)}, ${h(big(bed.w))} by ${h(big(bed.h))}: click to place a plant"` : ""} style="aspect-ratio:${(bed.w + pad * 2) / (bed.h + pad * 2)}">
      <rect class="soil" x="0" y="0" width="${bed.w}" height="${bed.h}"/>`;
    for (let x = u.patch; x < bed.w - 0.01; x += u.patch) o += `<line class="patch" x1="${x}" x2="${x}" y1="0" y2="${bed.h}"/>`;
    for (let y = u.patch; y < bed.h - 0.01; y += u.patch) o += `<line class="patch" y1="${y}" y2="${y}" x1="0" x2="${bed.w}"/>`;
    const plants = s.plants.filter((p) => p.bed === bed.id);
    for (const p of plants) {
      const pl = s.plantings.find((x) => x.id === p.planting), pk = G.packetOf(g(), pl.packet), r = pk.spacing / 2, c = MOTIF[pk.motif] || "#6a9a3a";
      const bad = crowd.get(p.id), fam = rot.get(p.id);
      o += `<circle class="ring${bad ? " bad" : ""}${fam ? " fam" : ""}${sel === p.id ? " sel" : ""}" cx="${p.x}" cy="${p.y}" r="${r}" style="--c:${c}"/>`;
    }
    for (const p of plants) {
      const pl = s.plantings.find((x) => x.id === p.planting), pk = G.packetOf(g(), pl.packet), c = MOTIF[pk.motif] || "#6a9a3a", bad = crowd.get(p.id), fam = rot.get(p.id);
      const label = `${G.packetName(pk)} at ${U.fmtPos(p.x, g().units)} across, ${U.fmtPos(p.y, g().units)} down${bad ? ", crowded" : ""}${fam ? `, same family as last season (${fam.crop})` : ""}`;
      o += `<g ${interactive ? `class="plant" data-a="gd-plant" data-id="${h(p.id)}" tabindex="0" role="button" aria-pressed="${sel === p.id}" aria-label="${h(label)}"` : ""}><circle cx="${p.x}" cy="${p.y}" r="${Math.max(1.2, Math.min(pk.spacing / 2, 4))}" fill="${c}" stroke="#2b2b2b" stroke-width="0.4"/>${bad ? `<text class="flag" x="${p.x}" y="${p.y - Math.min(pk.spacing / 2, 4) - 0.8}" text-anchor="middle">!</text>` : ""}<title>${h(label)}</title></g>`;
    }
    return o + "</svg>";
  }

  VIEWS.garden = () => {
    const u = ui.garden, gd = g(), s = S(), t = T(), tab = u.tab;
    const damaged = X.S.damaged?.garden;
    const aside = `<div class="side-h">Garden · ${s.year}</div>${TABS.map(([id, l]) => `<button class="pick${tab === id ? " on" : ""}" data-a="gd-tab" data-v="${id}">${l}</button>`).join("")}
      <div class="side-h">Seasons</div><div class="bunting">${gd.seasons.map((x) => `<button class="b sm" aria-pressed="${x.id === s.id}" data-a="gd-season" data-id="${h(x.id)}">${x.year}</button>`).join("")}</div>
      <button class="pick" data-a="gd-print" style="margin-top:8px">Print the plan</button>
      <p class="small muted" style="margin:10px 2px 0">Frost: ${s.lastFrost ? `last ${h(D.fmt(s.lastFrost))}` : "no last frost set"}, ${s.firstFrost ? `first ${h(D.fmt(s.firstFrost))}` : "no first frost set"}${s.exampleDates ? " (example dates)" : ""}.</p>`;
    let o = damaged ? `<div class="helpbox">A saved garden couldn't be read (${h(damaged.problem)}). It was set aside, not deleted. <button class="b sm" data-a="gd-damaged">Download it</button></div>` : "";
    if (gd.example) o += `<p class="small muted" style="margin:0 0 6px">This example garden, its dates and harvests are invented.</p>`;
    if (tab === "beds") {
      const crowd = G.crowding(gd), rot = G.rotation(gd), sowings = s.plantings;
      if (!sowings.find((p) => p.id === u.sowing)) u.sowing = sowings[0]?.id || "";
      o += `<div class="row"><label class="lbl grow"><span>Planting with</span><select data-c="gd-sowing">${sowings.length ? sowings.map((p) => opt(p.id, sowName(p), u.sowing)).join("") : opt("", "Add a sowing first (Sowings tab)", "")}</select></label>
        ${u.sowing ? (() => { const pk = G.packetOf(gd, s.plantings.find((p) => p.id === u.sowing).packet), left = G.seedsLeft(gd, pk.id); return `<span class="chip" style="margin-top:14px">spacing ${h(small(pk.spacing))}${left.counted ? ` · ${left.left} seeds left` : ""}</span>`; })() : ""}
        <span class="chip ${crowd.size ? "st-high" : ""}" style="margin-top:14px">${crowd.size ? `⚠ ${crowd.size} crowded` : "✓ nothing crowded"}</span>${rot.size ? `<span class="chip st-soon" style="margin-top:14px">◌ ${rot.size} same family as last season</span>` : ""}</div>`;
      const sel = s.plants.find((p) => p.id === u.sel);
      if (sel) {
        const pl = s.plantings.find((x) => x.id === sel.planting), pk = G.packetOf(gd, pl.packet), bad = crowd.get(sel.id), fam = rot.get(sel.id), bed = s.beds.find((b) => b.id === sel.bed);
        o += `<div class="helpbox sel-box" style="margin:8px 0"><b>${h(G.packetName(pk))}</b> in ${h(bed.name)} at ${h(U.fmtPos(sel.x, gd.units))} across, ${h(U.fmtPos(sel.y, gd.units))} down · sown ${h(D.fmt(pl.sow, true))}
          ${bad ? `<div class="late-t small">⚠ ${G.crowdingText(gd, bad, pk).map(h).join("; ")}</div>` : '<div class="small">✓ Has its room.</div>'}${fam ? `<div class="small">◌ ${h(fam.family)} grew here in ${fam.year} (${h(fam.crop)}).</div>` : ""}
          <div class="row" style="margin-top:6px"><label class="row small" style="gap:4px">Move to <input type="number" step="any" min="0" value="${U.fromCm(sel.x, us().small)}" data-f="mv-x" style="width:70px" aria-label="Across (${us().smallName})"> × <input type="number" step="any" min="0" value="${U.fromCm(sel.y, us().small)}" data-f="mv-y" style="width:70px" aria-label="Down (${us().smallName})"> ${us().small}</label>
          <select data-f="mv-bed" style="width:auto" aria-label="Bed">${s.beds.map((b) => opt(b.id, b.name, sel.bed)).join("")}</select><button class="b sm" data-a="gd-move">Move</button><button class="b sm del" data-a="gd-remove">Remove plant</button><button class="b sm" data-a="gd-unsel">Done</button></div></div>`;
      }
      for (const bed of s.beds) {
        const n = s.plants.filter((p) => p.bed === bed.id);
        o += `<div class="card bed"><h3>${h(bed.name)}<span class="muted small">${h(big(bed.w))} × ${h(big(bed.h))} · ${n.length} plant${n.length === 1 ? "" : "s"} · squares are ${h(us().patchName)}</span></h3>${bedSvg(bed, crowd, rot)}
          <div class="row small" style="margin-top:6px"><span>Place by number:</span><input type="number" step="any" min="0" data-f="at-x-${h(bed.id)}" placeholder="across" style="width:74px" aria-label="Across (${us().smallName})"><input type="number" step="any" min="0" data-f="at-y-${h(bed.id)}" placeholder="down" style="width:74px" aria-label="Down (${us().smallName})"><span>${us().small}</span>
          <button class="b sm" data-a="gd-place" data-bed="${h(bed.id)}" ${u.sowing ? "" : "disabled"}>Place one</button><button class="b sm" data-a="gd-row" data-bed="${h(bed.id)}" ${u.sowing ? "" : "disabled"} title="A row along the across line from the position typed to the far edge, at the plant's own spacing">Row to the far edge</button>
          <span class="grow"></span><details class="inline"><summary>Edit bed</summary><span class="row" style="margin-top:4px"><input type="text" value="${h(bed.name)}" data-f="eb-n-${h(bed.id)}" style="width:120px" aria-label="Bed name"><input type="number" step="any" value="${U.fromCm(bed.w, us().big)}" data-f="eb-w-${h(bed.id)}" style="width:64px" aria-label="Length (${us().bigName})"> × <input type="number" step="any" value="${U.fromCm(bed.h, us().big)}" data-f="eb-h-${h(bed.id)}" style="width:64px" aria-label="Width (${us().bigName})"> ${us().big}
          <button class="b sm" data-a="gd-bed-save" data-bed="${h(bed.id)}">Save</button><button class="b sm del" data-a="gd-bed-del" data-bed="${h(bed.id)}">Delete bed</button></span></details></div>
          ${n.length ? `<details class="tbl"><summary>Plants in this bed as a list</summary><table class="grid-t"><tr><th>Crop</th><th>Across</th><th>Down</th><th>Check</th><th><span class="sr-only">Actions</span></th></tr>${n.map((p) => { const pk = G.packetOf(gd, s.plantings.find((x) => x.id === p.planting).packet), bad = crowd.get(p.id); return `<tr><td>${h(G.packetName(pk))}</td><td>${h(U.fmtPos(p.x, gd.units))}</td><td>${h(U.fmtPos(p.y, gd.units))}</td><td class="small">${bad ? `<span class="late-t">⚠ ${G.crowdingText(gd, bad, pk).map(h).join("; ")}</span>` : "✓"}${rot.get(p.id) ? " · ◌ same family as last season" : ""}</td><td><button class="b sm" data-a="gd-plant" data-id="${h(p.id)}">Select</button></td></tr>`; }).join("")}</table></details>` : ""}</div>`;
      }
      o += `<div class="card"><h3>Add a bed</h3><div class="row"><input type="text" data-f="nb-name" placeholder="Name (Kitchen bed)" style="width:160px" aria-label="Bed name"><input type="number" step="any" min="0" data-f="nb-w" placeholder="length" style="width:80px" aria-label="Length (${us().bigName})"> × <input type="number" step="any" min="0" data-f="nb-h" placeholder="width" style="width:80px" aria-label="Width (${us().bigName})"> ${us().bigName}<button class="b go" data-a="gd-bed-add" ${s.beds.length >= G.LIMITS.beds ? "disabled" : ""}>Add bed</button></div></div>`;
    } else if (tab === "sowings") {
      o += `<div class="card"><h3>Sow something</h3><div class="row"><select data-f="sw-pk" data-c="gd-sw-pk" style="width:auto" aria-label="Seed packet">${gd.packets.map((p) => opt(p.id, G.packetName(p), u.pk || "")).join("")}</select>
        ${(() => { const pk = G.packetOf(gd, u.pk) || gd.packets[0]; return pk ? `<label class="lbl"><span>${pk.method === "sets" ? "Plant sets on" : pk.method === "indoors" ? "Sow indoors on" : "Sow on"}</span><input type="date" data-f="sw-date" value="${G.suggestSow(pk, s, t)}"></label>${pk.method === "indoors" ? `<label class="lbl"><span>Plant out (blank = after ${pk.indoorDays} days)</span><input type="date" data-f="sw-out"></label>` : ""}<button class="b go" data-a="gd-sow" style="margin-top:14px">Add sowing</button>` : '<span class="muted">Add a seed packet first.</span>'; })()}</div>
        <p class="small muted" style="margin:4px 0 0">The first date is a guess from your last frost date${s.lastFrost ? "" : " (none set, so today)"}: change it to what you'll really do.</p></div>`;
      o += s.plantings.length ? `<table class="grid-t"><tr><th>Crop</th><th>Sown</th><th>Out</th><th>Plants</th><th>Fit</th><th><span class="sr-only">Actions</span></th></tr>${[...s.plantings].sort((a, b) => a.sow.localeCompare(b.sow)).map((pl) => { const pk = G.packetOf(gd, pl.packet), f = G.frostFit(pl, pk, s), n = s.plants.filter((p) => p.planting === pl.id).length; return `<tr><td>${h(G.packetName(pk))}</td><td><input type="date" value="${pl.sow}" data-c="gd-pl" data-k="sow" data-id="${h(pl.id)}" aria-label="Sowing date"></td><td>${pk.method === "indoors" ? `<input type="date" value="${pl.transplant || ""}" data-c="gd-pl" data-k="transplant" data-id="${h(pl.id)}" aria-label="Planting-out date">` : "–"}</td><td class="num">${n}</td><td class="fit-${f.status}" title="${h(f.lines.join(". "))}">${FIT[f.status]} ${h(G.FIT_TEXT[f.status])}</td>
        <td><details class="inline"><summary>Repeat</summary><span class="row" style="margin-top:4px">every <input type="number" min="1" max="365" value="14" data-f="rp-n-${h(pl.id)}" style="width:56px" aria-label="Days between sowings"> days until <input type="date" data-f="rp-u-${h(pl.id)}" value="${D.addDays(pl.sow, 42)}" aria-label="Last sowing"><button class="b sm" data-a="gd-repeat" data-id="${h(pl.id)}">Add repeats</button></span></details><button class="b ic sm del" data-a="gd-pl-del" data-id="${h(pl.id)}" aria-label="Delete this sowing">×</button></td></tr>`; }).join("")}</table>` : '<div class="empty">Nothing sown this season yet.</div>';
    } else if (tab === "timeline") {
      o += timeline(s, t);
    } else if (tab === "packets") {
      const e = u.pkEdit && G.packetOf(gd, u.pkEdit), v = e || { name: "", variety: "", family: "", motif: "herb", spacing: U.toCm(6, "in"), method: "direct", indoorDays: 0, days: 60, countFrom: "sow", harvestDays: 14, tender: false, seeds: "", perSpot: 1, notes: "" };
      o += `<p class="small muted" style="margin:0 0 6px">Starter packets show "${h(G.TYPICAL)}". Spacing and days to maturity: CSU Extension Vegetable Planting Guide (kale: University of Missouri Extension G6201).</p>
        <table class="grid-t"><tr><th>Crop</th><th>Family</th><th class="num">Spacing</th><th>How</th><th class="num">Days</th><th class="num">Seeds left</th><th><span class="sr-only">Actions</span></th></tr>${gd.packets.map((p) => { const l = G.seedsLeft(gd, p.id); return `<tr><td><i class="dot" style="background:${MOTIF[p.motif]}"></i> ${h(G.packetName(p))}${p.typical ? ' <span class="small muted">typical</span>' : ""}${p.tender ? ' <span class="chip">frost tender</span>' : ""}</td><td class="small">${h(p.family)}</td><td class="num">${h(small(p.spacing))}</td><td class="small">${p.method === "indoors" ? `indoors ${p.indoorDays} d` : p.method === "sets" ? "sets" : "direct"}</td><td class="num">${p.days}${p.countFrom === "transplant" ? "*" : ""}</td><td class="num">${l.counted ? l.left + (l.short ? ` <span class="late-t">(${l.short} short)</span>` : "") : "–"}</td><td><button class="b sm" data-a="gd-pk-edit" data-id="${h(p.id)}">Edit</button><button class="b ic sm del" data-a="gd-pk-del" data-id="${h(p.id)}" aria-label="Remove ${h(G.packetName(p))}">×</button></td></tr>`; }).join("")}</table>
        <p class="small muted">* counted from planting out.</p>
        <details class="card" ${e ? "open" : ""}><summary><b>${e ? `Edit ${h(G.packetName(e))}` : "+ Add a seed packet"}</b></summary><div class="form-grid" style="margin-top:8px">
        <label class="lbl"><span>Crop</span><input type="text" data-f="pk-name" value="${h(v.name)}"></label><label class="lbl"><span>Variety</span><input type="text" data-f="pk-variety" value="${h(v.variety)}"></label>
        <label class="lbl"><span>Plant family (for the same-spot check)</span><input type="text" data-f="pk-family" value="${h(v.family)}" list="gd-fams"></label><label class="lbl"><span>Picture</span><select data-f="pk-motif">${G.MOTIFS.map((m) => opt(m, m, v.motif)).join("")}</select></label>
        <label class="lbl"><span>Spacing (${us().smallName})</span><input type="number" step="any" min="0" data-f="pk-spacing" value="${U.fromCm(v.spacing, us().small)}"></label><label class="lbl"><span>Sown</span><select data-f="pk-method">${opt("direct", "Straight outside", v.method)}${opt("indoors", "Indoors, then planted out", v.method)}${opt("sets", "From sets or bulbs", v.method)}</select></label>
        <label class="lbl"><span>Days indoors</span><input type="number" min="0" data-f="pk-indoor" value="${v.indoorDays}"></label><label class="lbl"><span>Days to maturity</span><input type="number" min="1" data-f="pk-days" value="${v.days}"></label>
        <label class="lbl"><span>Counted from</span><select data-f="pk-count">${opt("sow", "Sowing", v.countFrom)}${opt("transplant", "Planting out", v.countFrom)}</select></label><label class="lbl"><span>Days of picking</span><input type="number" min="0" data-f="pk-harvest" value="${v.harvestDays}"></label>
        <label class="lbl"><span>Seeds in the packet (blank = don't count)</span><input type="number" min="0" data-f="pk-seeds" value="${v.seeds ?? ""}"></label><label class="lbl"><span>Seeds per spot</span><input type="number" min="1" data-f="pk-per" value="${v.perSpot}"></label>
        <label class="check"><input type="checkbox" data-f="pk-tender" ${v.tender ? "checked" : ""}> Frost tender</label><label class="lbl wide"><span>Notes</span><input type="text" data-f="pk-notes" value="${h(v.notes)}"></label></div>
        <datalist id="gd-fams">${[...new Set(gd.packets.map((p) => p.family).filter(Boolean))].map((f) => `<option value="${h(f)}">`).join("")}</datalist>
        <div class="row" style="margin-top:8px"><button class="b go" data-a="gd-pk-save" data-id="${h(e?.id || "")}">${e ? "Save" : "Add packet"}</button>${e ? '<button class="b" data-a="gd-pk-edit" data-id="">Cancel</button>' : ""}</div></details>`;
    } else if (tab === "journal") {
      const f = u.jf || {}, list = G.filterJournal(gd, f), years = [...new Set(gd.journal.map((e) => +e.date.slice(0, 4)))].sort((a, b) => b - a);
      o += `<div class="card"><h3>Add to the journal</h3><div class="row"><input type="date" data-f="jr-date" value="${t}" style="width:140px" aria-label="Date"><select data-f="jr-type" style="width:auto" aria-label="What you did">${G.ENTRY_TYPES.map((x) => opt(x, x, "note")).join("")}</select>
        <select data-f="jr-bed" style="width:auto" aria-label="Bed">${opt("", "Whole garden", "")}${s.beds.map((b) => opt(b.id, b.name, "")).join("")}</select><select data-f="jr-pk" style="width:auto" aria-label="Crop">${opt("", "No crop", "")}${gd.packets.map((p) => opt(p.id, G.packetName(p), "")).join("")}</select>
        <input type="text" inputmode="decimal" data-f="jr-amt" placeholder="Amount" style="width:76px" aria-label="Harvest amount"><select data-f="jr-unit" style="width:auto" aria-label="Unit">${G.HARVEST_UNITS.map((x) => opt(x, x, "")).join("")}</select></div>
        <div class="row" style="margin-top:6px"><input class="grow" type="text" data-f="jr-note" placeholder="Note" aria-label="Note"><button class="b go" data-a="gd-jr-add">Add</button></div></div>
        <div class="row" style="margin:8px 0"><span class="small">Show:</span><select data-c="gd-jf" data-k="type" style="width:auto" aria-label="Filter by type">${opt("", "Everything", f.type || "")}${G.ENTRY_TYPES.map((x) => opt(x, x, f.type || "")).join("")}</select>
        <select data-c="gd-jf" data-k="year" style="width:auto" aria-label="Filter by year">${opt("", "Every year", f.year || "")}${years.map((y) => opt(y, y, f.year || "")).join("")}</select><input type="text" value="${h(f.text || "")}" data-c="gd-jf" data-k="text" placeholder="Words…" style="width:140px" aria-label="Search the journal"><span class="grow"></span><button class="b sm" data-a="gd-jr-csv">CSV</button></div>`;
      o += list.length ? `<ul class="ticks">${list.slice(0, 80).map((e) => { const p = G.packetOf(gd, e.packet); return `<li><span class="small muted" style="width:86px">${h(D.fmt(e.date, true))}</span><span class="grow"><b>${h(e.type)}</b>${p ? " " + h(G.packetName(p)) : ""}${e.amount != null ? ` · ${e.amount} ${h(e.unit)}` : ""}${G.entryBedName(gd, e) ? ` <span class="note-line">${h(G.entryBedName(gd, e))}</span>` : ""}${e.note ? `<div class="small">${h(e.note)}</div>` : ""}</span><button class="b ic sm del" data-a="gd-jr-del" data-id="${h(e.id)}" aria-label="Delete this entry">×</button></li>`; }).join("")}</ul>` : '<div class="empty">No entries.</div>';
      const tot = G.harvestTotals(gd);
      if (tot.length) o += `<div class="card" style="margin-top:10px"><h3>Harvest totals<span class="muted small">units are never added together</span></h3><table class="grid-t"><tr><th>Year</th><th>Crop</th><th class="num">Total</th><th class="num">Pickings</th></tr>${tot.map((r) => `<tr><td>${r.year}</td><td>${h(r.crop)}</td><td class="num">${r.unit ? `${r.amount} ${h(r.unit)}` : "not weighed"}</td><td class="num">${r.entries}</td></tr>`).join("")}</table></div>`;
    } else {
      o += `<div class="card"><h3>Frost dates for ${s.year}</h3><p class="small" style="margin:0 0 6px">Your own dates (from your own records, a local almanac, or a NOAA station below). Everything on the timeline is worked from them.</p><div class="row">
        <label class="lbl"><span>Last frost (spring)</span><input type="date" data-f="fr-last" value="${s.lastFrost || ""}"></label><label class="lbl"><span>First frost (autumn)</span><input type="date" data-f="fr-first" value="${s.firstFrost || ""}"></label><button class="b go" data-a="gd-frost" style="margin-top:14px">Save frost dates</button></div>
        <div class="row" style="margin-top:8px"><select data-f="fr-station" class="grow" aria-label="NOAA station">${FROST_STATIONS.map((x) => opt(x.id, stationLabel(x), "")).join("")}</select><button class="b" data-a="gd-frost-station">Use this station's dates</button></div>
        <p class="small muted" style="margin:6px 0 0">Station dates: ${h(FROST_SOURCE.title)} (${h(FROST_SOURCE.url)}). They are the median dates of the last spring and first autumn 32 °F freeze: in about half of years the spring freeze comes later, or the autumn one earlier. Frost can form a few degrees above 32 °F, and your garden may differ from the airport. Phoenix, Orlando and Honolulu are not listed: they freeze in fewer than half of years.</p></div>
        <div class="card" style="margin-top:10px"><h3>Seasons</h3><p class="small" style="margin:0 0 6px">A new season copies this season's beds, empty, and moves the frost dates on. Planned seeds come off the packets' counts.</p>
        <div class="row"><input type="number" min="1900" max="2198" value="${Math.max(...gd.seasons.map((x) => x.year)) + 1}" data-f="ns-year" style="width:90px" aria-label="Year"><button class="b go" data-a="gd-newseason">Start that season</button><span class="grow"></span><button class="b del" data-a="gd-delseason" ${gd.seasons.length < 2 ? "disabled" : ""}>Delete the ${s.year} season</button></div></div>
        <div class="card" style="margin-top:10px"><h3>Units</h3><div class="row"><label class="check"><input type="radio" name="gd-units" data-c="gd-units" value="ft" ${gd.units === "ft" ? "checked" : ""}> Feet and inches</label><label class="check"><input type="radio" name="gd-units" data-c="gd-units" value="m" ${gd.units === "m" ? "checked" : ""}> Metres and centimetres</label></div></div>
        <div class="card" style="margin-top:10px"><h3>Start over</h3><p class="small" style="margin:0 0 6px">Clears the garden and keeps the starter seed packets.</p><button class="b del" data-a="gd-blank">Start my own garden</button></div>`;
    }
    return { split: true, aside, main: o };
  };
  /** Sowing, growing and picking for every sowing on one time axis, with your frost dates as lines. */
  function timeline(s, t) {
    const gd = g(), months = G.calendarMonths(gd, s), rows = [...s.plantings].sort((a, b) => a.sow.localeCompare(b.sow));
    if (!rows.length) return '<div class="empty">Add a sowing to see its timeline.</div>';
    const d0 = D.toDay(months[0]), d1 = D.toDay(D.nextMonth(months[months.length - 1])), W = 720, left = 150, rh = 20, top = 22, H = top + rows.length * rh + 8;
    const x = (iso) => left + ((D.toDay(iso) - d0) / (d1 - d0)) * (W - left - 6);
    let svg = `<svg class="viz-svg gantt" viewBox="0 0 ${W} ${H}" role="group" aria-label="Sowing, growing and harvest timeline">`;
    months.forEach((m) => { const xx = x(m).toFixed(1); svg += `<line class="grid" x1="${xx}" x2="${xx}" y1="${top - 4}" y2="${H - 4}"/><text class="ax" x="${(+xx + 3).toFixed(1)}" y="13">${D.MONTHS[+m.slice(5, 7) - 1].slice(0, 3)}</text>`; });
    rows.forEach((pl, i) => {
      const pk = G.packetOf(gd, pl.packet), f = G.frostFit(pl, pk, s), y = top + i * rh, cx = (a, b, cls) => (b > a ? `<rect class="${cls}" x="${x(a).toFixed(1)}" y="${y + 4}" width="${Math.max(1, x(b) - x(a)).toFixed(1)}" height="${rh - 8}" rx="2"/>` : "");
      svg += `<text class="ax" x="${left - 6}" y="${y + rh / 2 + 4}" text-anchor="end">${esc(G.packetName(pk).slice(0, 22))} ${FIT[f.status]}</text>`;
      if (f.transplant) svg += cx(f.sow, f.transplant, "ph-in");
      svg += cx(f.outside, f.harvestStart, "ph-grow") + cx(f.harvestStart, D.addDays(f.harvestEnd, 1), "ph-pick");
      const tip = `${G.packetName(pk)}: ${f.lines.join(". ")}. ${G.FIT_TEXT[f.status]}.`;
      svg += `<rect class="hit" x="0" y="${y}" width="${W}" height="${rh}" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}"/>`;
    });
    for (const [d, l] of [[s.lastFrost, "last frost"], [s.firstFrost, "first frost"]]) if (d && D.toDay(d) >= d0 && D.toDay(d) <= d1) { const xx = x(d).toFixed(1); svg += `<line class="ref" x1="${xx}" x2="${xx}" y1="${top - 4}" y2="${H - 2}"/><text class="ax ref-t" x="${(+xx + 3).toFixed(1)}" y="${H - 2}">${l}</text>`; }
    if (D.toDay(t) >= d0 && D.toDay(t) <= d1) { const xx = x(t).toFixed(1); svg += `<line class="today-l" x1="${xx}" x2="${xx}" y1="${top - 6}" y2="${H - 4}"/>`; }
    svg += "</svg>";
    const legend = [{ name: "Indoors", cls: "ph-in" }, { name: "Growing outside", cls: "ph-grow" }, { name: "Picking", cls: "ph-pick" }];
    return `<div class="card">${vizBox(svg, { legend, hint: "Point at or tab to a row to read its sums. Dashed lines are your frost dates." })}</div>
      <details class="tbl" open><summary>The same as a table</summary><table class="grid-t"><tr><th>Crop</th><th>Sow</th><th>Outside</th><th>First harvest</th><th>Last harvest</th><th>Frost</th></tr>${rows.map((pl) => { const pk = G.packetOf(gd, pl.packet), f = G.frostFit(pl, pk, s); return `<tr><td>${h(G.packetName(pk))}</td><td>${h(D.fmt(f.sow))}</td><td>${h(D.fmt(f.outside))}</td><td>${h(D.fmt(f.harvestStart, true))}</td><td>${h(D.fmt(f.harvestEnd, true))}</td><td class="fit-${f.status}"><details class="inline"><summary>${FIT[f.status]} ${h(G.FIT_TEXT[f.status])}</summary><ul class="small">${f.lines.map((l) => `<li>${h(l)}</li>`).join("")}</ul></details></td></tr>`; }).join("")}</table></details>`;
  }
  // ---------- actions
  const num = (b, f, unit) => { const v = field(b, f).value; return v === "" ? NaN : U.toCm(Number(v), unit); };
  ACT["gd-tab"] = (b) => { ui.garden.tab = b.dataset.v; X.paint("garden"); };
  ACT["gd-season"] = (b) => { g().season = b.dataset.id; ui.garden.sel = null; X.commit(); };
  CHG["gd-sowing"] = (el) => { ui.garden.sowing = el.value; X.paint("garden"); };
  ACT["gd-soil"] = (b, ev) => {
    if (!ui.garden.sowing) { toast("Add a sowing first (Sowings tab), then pick it here."); return; }
    const svg = b.closest("svg"), m = svg.getScreenCTM(); if (!m) return;
    const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse()), bed = S().beds.find((x) => x.id === b.dataset.bed); if (!bed) return;
    const snap = us().snap, x = Math.min(bed.w, Math.max(0, U.snapTo(pt.x, snap))), y = Math.min(bed.h, Math.max(0, U.snapTo(pt.y, snap)));
    const r = doG(null, (gd) => G.placePlant(gd, { planting: ui.garden.sowing, bed: bed.id, x, y }));
    if (r) { const c = G.crowding(g()).get(r.id); if (c) toast(`Placed, but it's crowded: ${G.crowdingText(g(), c, G.packetOf(g(), S().plantings.find((p) => p.id === r.planting).packet))[0]}.`); }
  };
  ACT["gd-plant"] = (b, ev) => { ev?.stopPropagation?.(); ui.garden.sel = ui.garden.sel === b.dataset.id ? null : b.dataset.id; X.paint("garden"); };
  ACT["gd-unsel"] = () => { ui.garden.sel = null; X.paint("garden"); };
  ACT["gd-move"] = (b) => { if (doG("Moved.", (gd) => G.movePlant(gd, ui.garden.sel, { bed: field(b, "mv-bed").value, x: num(b, "mv-x", us().small), y: num(b, "mv-y", us().small) }))) X.paint("garden"); };
  ACT["gd-remove"] = () => { if (doG("Removed the plant.", (gd) => G.removePlant(gd, ui.garden.sel))) { ui.garden.sel = null; X.paint("garden"); } };
  ACT["gd-place"] = (b) => doG(null, (gd) => G.placePlant(gd, { planting: ui.garden.sowing, bed: b.dataset.bed, x: num(b, "at-x-" + b.dataset.bed, us().small), y: num(b, "at-y-" + b.dataset.bed, us().small) }));
  ACT["gd-row"] = (b) => {
    const bed = S().beds.find((x) => x.id === b.dataset.bed), x0 = num(b, "at-x-" + bed.id, us().small), y0 = num(b, "at-y-" + bed.id, us().small);
    let r; if (doG(null, (gd) => { r = G.placeRow(gd, { planting: ui.garden.sowing, bed: bed.id, a: { x: x0, y: y0 }, b: { x: bed.w, y: y0 } }); return r; })) toast(`Placed ${r.placed.length}${r.skipped ? `; ${r.skipped} didn't go in (${r.problem})` : ""}.`);
  };
  ACT["gd-bed-add"] = (b) => doG("Added the bed.", (gd) => G.addBed(gd, { name: field(b, "nb-name").value, w: num(b, "nb-w", us().big), h: num(b, "nb-h", us().big) }));
  ACT["gd-bed-save"] = (b) => { const id = b.dataset.bed; doG("Saved the bed.", (gd) => G.updateBed(gd, id, { name: field(b, "eb-n-" + id).value, w: num(b, "eb-w-" + id, us().big), h: num(b, "eb-h-" + id, us().big) })); };
  ACT["gd-bed-del"] = (b) => { const bed = S().beds.find((x) => x.id === b.dataset.bed); X.undoable(`Deleted ${bed.name} and its plants.`, () => { G.removeBed(g(), bed.id); g().modified = new Date().toISOString(); }); };
  CHG["gd-sw-pk"] = (el) => { ui.garden.pk = el.value; X.paint("garden"); };
  ACT["gd-sow"] = (b) => { const r = doG("Added the sowing. Place it in a bed on the Beds tab.", (gd) => G.addPlanting(gd, field(b, "sw-pk").value, field(b, "sw-date").value, field(b, "sw-out")?.value || null)); if (r) ui.garden.sowing = r.id; };
  CHG["gd-pl"] = (el) => doG(null, (gd) => G.updatePlanting(gd, el.dataset.id, { [el.dataset.k]: el.value || null }));
  ACT["gd-pl-del"] = (b) => { const pl = S().plantings.find((x) => x.id === b.dataset.id); X.undoable(`Deleted the sowing and its ${S().plants.filter((p) => p.planting === pl.id).length} plants.`, () => { G.removePlanting(g(), pl.id); g().modified = new Date().toISOString(); }); };
  ACT["gd-repeat"] = (b) => { const id = b.dataset.id; doG((r) => `Added ${r.length} more sowing${r.length === 1 ? "" : "s"}.`, (gd) => G.addSuccession(gd, id, field(b, "rp-n-" + id).value, field(b, "rp-u-" + id).value)); };
  ACT["gd-pk-edit"] = (b) => { ui.garden.pkEdit = b.dataset.id || null; X.paint("garden"); };
  ACT["gd-pk-save"] = (b) => {
    const v = { name: field(b, "pk-name").value, variety: field(b, "pk-variety").value, family: field(b, "pk-family").value, motif: field(b, "pk-motif").value, spacing: num(b, "pk-spacing", us().small), method: field(b, "pk-method").value,
      indoorDays: field(b, "pk-indoor").value, days: field(b, "pk-days").value, countFrom: field(b, "pk-count").value, harvestDays: field(b, "pk-harvest").value, seeds: field(b, "pk-seeds").value, perSpot: field(b, "pk-per").value, tender: field(b, "pk-tender").checked, notes: field(b, "pk-notes").value, typical: false };
    if (doG(b.dataset.id ? "Saved the packet." : "Added the packet.", (gd) => (b.dataset.id ? G.updatePacket(gd, b.dataset.id, v) : G.addPacket(gd, v)))) { ui.garden.pkEdit = null; X.paint("garden"); }
  };
  ACT["gd-pk-del"] = (b) => doG("Removed the packet.", (gd) => G.removePacket(gd, b.dataset.id));
  ACT["gd-jr-add"] = (b) => doG("Added to the journal.", (gd) => G.addEntry(gd, { date: field(b, "jr-date").value, type: field(b, "jr-type").value, bed: field(b, "jr-bed").value, packet: field(b, "jr-pk").value, amount: field(b, "jr-type").value === "harvested" ? field(b, "jr-amt").value : "", unit: field(b, "jr-unit").value, note: field(b, "jr-note").value }));
  ACT["gd-jr-del"] = (b) => doG("Deleted the entry.", (gd) => G.removeEntry(gd, b.dataset.id));
  CHG["gd-jf"] = (el) => { ui.garden.jf = { ...(ui.garden.jf || {}), [el.dataset.k]: el.dataset.k === "year" && el.value ? Number(el.value) : el.value }; X.paint("garden"); };
  ACT["gd-jr-csv"] = () => X.download("garden-journal.csv", G.journalCSV(g(), G.filterJournal(g(), ui.garden.jf || {})), "text/csv");
  ACT["gd-frost"] = (b) => doG("Saved the frost dates.", (gd) => G.setFrost(gd, { lastFrost: field(b, "fr-last").value, firstFrost: field(b, "fr-first").value }));
  ACT["gd-frost-station"] = (b) => doG("Used the station's median freeze dates.", (gd) => { const d = stationFrost(field(b, "fr-station").value, G.currentSeason(gd).year); if (!d) throw new Error("Pick a station first."); return G.setFrost(gd, d); });
  ACT["gd-newseason"] = (b) => doG((s) => `Started ${s.year}. The beds came over, empty.`, (gd) => G.newSeason(gd, field(b, "ns-year").value));
  ACT["gd-delseason"] = () => { const s = S(); X.undoable(`Deleted the ${s.year} season.`, () => { G.removeSeason(g(), s.id); g().modified = new Date().toISOString(); }); };
  CHG["gd-units"] = (el) => { g().units = el.value === "m" ? "m" : "ft"; g().modified = new Date().toISOString(); X.commit(); };
  ACT["gd-blank"] = () => X.undoable("Cleared the garden. The starter packets are still there.", () => { X.S.garden = blankGarden(T()); });
  ACT["gd-damaged"] = () => X.download("garden-set-aside.json", JSON.stringify(X.S.damaged.garden, null, 1), "application/json");
  ACT["gd-print"] = () => {
    const gd = g(), s = S(), crowd = G.crowding(gd), rot = G.rotation(gd);
    const beds = s.beds.map((b) => `<h2>${esc(b.name)} <small>${esc(big(b.w))} × ${esc(big(b.h))}</small></h2><div class="bedp">${bedSvg(b, crowd, rot, false)}</div>`).join("");
    const rows = [...s.plantings].sort((a, b) => a.sow.localeCompare(b.sow)).map((pl) => { const pk = G.packetOf(gd, pl.packet), f = G.frostFit(pl, pk, s); return `<tr><td>${esc(G.packetName(pk))}</td><td>${esc(D.fmt(f.sow, true))}</td><td>${esc(D.fmt(f.outside, true))}</td><td>${esc(D.fmt(f.harvestStart, true))} to ${esc(D.fmt(f.harvestEnd, true))}</td><td>${esc(G.FIT_TEXT[f.status])}</td><td>${s.plants.filter((p) => p.planting === pl.id).length}</td></tr>`; }).join("");
    X.printPage(`<!doctype html><html><head><meta charset="utf-8"><title>Garden plan ${s.year}</title><style>body{font-family:Georgia,'Segoe UI',serif;margin:24px;color:#222}h1{font-size:22px}h2{font-size:15px;margin:16px 0 4px}table{border-collapse:collapse;width:100%;font-size:12.5px}td,th{border:1px solid #888;padding:4px;text-align:left}th{background:#eee}.bedp svg{width:100%;max-width:640px;height:auto}.soil{fill:#efe3cf;stroke:#6b5a3e;stroke-width:.6}.patch{stroke:#d2c3a6;stroke-width:.3}.ring{fill:var(--c);fill-opacity:.18;stroke:var(--c);stroke-width:.5}.ring.bad{stroke:#b8432f;stroke-dasharray:1.5 1}.flag{font:bold 4px sans-serif;fill:#b8432f}.meta{color:#666;font-size:12px}@media print{.noprint{display:none}}</style></head><body><p class="noprint meta">Use your browser's Print (Ctrl+P) to print or save as PDF.</p>
      <h1>Garden plan ${s.year}</h1><p class="meta">Last frost ${esc(s.lastFrost ? D.fmt(s.lastFrost, true) : "not set")} · first frost ${esc(s.firstFrost ? D.fmt(s.firstFrost, true) : "not set")}. Dates are worked from these and the packets' days; nothing predicts weather.</p>${beds}
      <h2>Sowings</h2><table><tr><th>Crop</th><th>Sow</th><th>Outside</th><th>Harvest</th><th>Frost</th><th>Plants</th></tr>${rows}</table></body></html>`);
  };
  X.MORE_GO.garden = (hit) => { ui.garden.tab = g().packets.some((p) => p.id === hit.id) ? "packets" : "beds"; };
}
