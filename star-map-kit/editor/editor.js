// Star Map Kit World Editor: edit worlds.json with forms instead of by hand. Run with `python starmap.py edit worlds.json`
// to save straight back to the file and build the site from here; opened any other way it works on a copy you open and
// download. The checks are the same as `starmap.py build` makes. MIT licence, Ignis27 Studios.
import { makeSurface, renderSphere } from "../assets/planet.js";

const $ = (s, r = document) => r.querySelector(s);
const KINDS = ["terran", "ocean", "jungle", "desert", "ice", "rock", "lava", "storm", "toxic", "crystal", "gas"];
const THEMES = { nebula: "Nebula: violet and teal", ember: "Ember: coal, flame and gold", aurora: "Aurora: polar green and violet", dusk: "Dusk" };
const PALETTE = ["#6fd3ff", "#ff7ad9", "#ffc65a", "#7dffb0", "#b48cff", "#ff8a5c", "#5ee6d8", "#f2f28a"];
const SIZES = ["small", "medium", "large"];
const STORE = "ignis.starmap.editor";
const slug = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "world";
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const EXAMPLE = {
  site: { title: "Lantern Bay Games", tagline: "Small worlds, made by hand", theme: "dusk", intro: "Every planet is one of our games. Hover a world to scan it, click to land.",
    links: [{ label: "itch.io", url: "https://itch.io" }], footer: "Made with Star Map Kit." },
  sectors: [{ id: "story", name: "Story", color: "#b48cff" }, { id: "cosy", name: "Cosy", color: "#7dffb0" }],
  worlds: [
    { id: "brassmoor", title: "Brassmoor", sector: "story", tagline: "A clockwork town forgets its maker.", description: "Walk the gears of a town that keeps time for no one.\n\nAbout four hours long, with two endings.",
      features: ["Hand-drawn town", "Two endings"], status: "Out now", size: "large", planet: { kind: "desert", seed: "brassmoor" }, links: [{ label: "Play on itch.io", url: "https://itch.io" }] },
    { id: "glassfen", title: "Glassfen", sector: "story", tagline: "A marsh that remembers everything.", features: ["Exploration"], status: "Prototype", size: "small", planet: { kind: "ice", seed: "glassfen" } },
    { id: "pocket-tales", title: "Pocket Tales", sector: "cosy", cluster: true, tagline: "Five tiny games in one box.", members: ["Teacup Garden", "Night Ferry", "Kite Day"], status: "Out now", planet: { kind: "gas", seed: "pocket" } },
    { id: "kelp-lantern", title: "Kelp Lantern", sector: "cosy", tagline: "Run a tea house at the bottom of the sea.", features: ["Tea brewing", "Decorating"], status: "Out now", planet: { kind: "ocean", seed: "kelp" } },
  ],
};

let data = null, sel = { type: "site" }, server = null, dirty = false;

// ---- the checks (the same rules as starmap.py) ----------------------------------------------------------------------
/** What's wrong with a link address, or "" when it looks fine (starmap.py's link_problem). */
export function linkProblem(url) {
  const u = String(url ?? "").trim();
  if (!u) return "has no address";
  if (/^(https?:\/\/[^/\s.]+\.\S+|https?:\/\/localhost\S*|mailto:[^\s@]+@[^\s@]+)$/i.test(u)) return "";
  if (/^https?\//i.test(u)) return `"${u}" is missing the colon in https://`;
  const m = u.match(/^([a-z][a-z0-9+.-]*):/i);
  if (m) {
    const sc = m[1].toLowerCase();
    if (sc === "http" || sc === "https") return `"${u}" is not a full web address (it should look like https://example.com)`;
    const guess = ["https", "http", "mailto"].find((g) => close(sc, g));
    return `"${u}" starts with "${sc}:"` + (guess ? ` (did you mean "${guess}:"?)` : ", which browsers won't open");
  }
  if (/^(www\.|[a-z0-9-]+\.(com|net|org|io|dev|co|uk|games|app)\b)/i.test(u)) return `"${u}" needs https:// in front, or it will be read as a page inside your site`;
  if (/\s/.test(u)) return `"${u}" has a space in it`;
  return "";
}
/** One letter added, dropped or changed (htp, htps, httpss, mailt). */
function close(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
function problems(d) {
  const out = [], sids = (d.sectors?.length ? d.sectors : [{ id: "all" }]).map((s) => slug(s.id || s.name));
  if (d.site?.theme && !THEMES[d.site.theme]) out.push({ bad: true, text: `The theme "${d.site.theme}" isn't one of ${Object.keys(THEMES).join(", ")}.`, go: { type: "site" } });
  const seenS = new Set();
  (d.sectors || []).forEach((s, i) => {
    if (s.color && !/^#[0-9a-f]{6}$/i.test(s.color)) out.push({ bad: true, text: `Sector "${s.name}": colour must look like #6fd3ff.`, go: { type: "site" } });
    const id = slug(s.id || s.name); if (seenS.has(id)) out.push({ bad: true, text: `Two sectors share the id "${id}".` }); seenS.add(id);
  });
  (d.site?.links || []).forEach((l) => { const p = linkProblem(l.url); if (p) out.push({ bad: true, text: `Top-bar link "${l.label || ""}": ${p}.`, go: { type: "site" } }); });
  if (!d.worlds?.length) out.push({ bad: true, text: "Add at least one world." });
  const seen = new Map();
  (d.worlds || []).forEach((w, i) => {
    const name = w.title?.trim() ? `"${w.title}"` : `World ${i + 1}`, go = { type: "world", i };
    if (!w.title?.trim()) out.push({ bad: true, text: `${name} has no title.`, go });
    const id = slug(w.id || w.title);
    if (seen.has(id)) out.push({ bad: true, text: `${name} and "${d.worlds[seen.get(id)].title}" would share the page address "${id}": give one its own id.`, go });
    seen.set(id, i);
    if (w.sector && !sids.includes(slug(w.sector))) out.push({ bad: true, text: `${name}: the sector "${w.sector}" doesn't exist.`, go });
    if (w.planet?.kind && !KINDS.includes(w.planet.kind)) out.push({ bad: true, text: `${name}: planet kind "${w.planet.kind}" isn't one of the kinds.`, go });
    if (w.size !== undefined && !SIZES.includes(w.size) && !(typeof w.size === "number" && w.size >= 40 && w.size <= 110))
      out.push({ bad: true, text: `${name}: size must be small, medium, large or 40 to 110 pixels.`, go });
    (w.links || []).forEach((l) => { const p = linkProblem(l.url); if (p) out.push({ bad: true, text: `${name}: link "${l.label || ""}": ${p}.`, go }); });
    if (!w.tagline?.trim()) out.push({ bad: false, text: `${name} has no tagline: the scan panel will look empty.`, go });
  });
  return out;
}

// ---- loading and saving ------------------------------------------------------------------------------------------
function use(d, where, keepSel = false) {
  data = d; data.site ||= {}; data.sectors ||= []; data.worlds ||= [];
  for (const w of data.worlds) { w.planet ||= {}; w.features ||= []; w.links ||= []; }
  $("[data-where]").textContent = where;
  if (!keepSel) sel = data.worlds.length ? { type: "world", i: 0 } : { type: "site" };
  dirty = false; draw();
}
function changed() {
  dirty = true;
  if (!server) try { localStorage.setItem(STORE, JSON.stringify(data)); } catch { /* storage off */ }
  checks(); list();
}
const clean = () => JSON.stringify(data, (k, v) => (Array.isArray(v) && !v.length && k !== "worlds") || v === "" ? undefined : v, 2) + "\n";

$("[data-open]").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  try { use(JSON.parse(await f.text()), f.name); toast(`Opened ${f.name}.`); }
  catch (err) { toast(`${f.name} isn't valid JSON: ${err.message}`); }
});
$("[data-new]").addEventListener("click", () => {
  if (dirty && !confirm("Start over with an empty map? Unsaved changes are lost.")) return;
  use({ site: { title: "My Worlds", theme: "nebula" }, sectors: [{ id: "worlds", name: "Worlds", color: PALETTE[0] }], worlds: [{ title: "First world", sector: "worlds", planet: { kind: "terran", seed: "first" } }] }, "New map");
});
$("[data-save]").addEventListener("click", async () => {
  const text = clean();
  if (server) {
    const r = await fetch("/api/worlds", { method: "POST", body: text }).then((x) => x.json()).catch(() => null);
    if (!r) return toast("Couldn't reach the kit: is `python starmap.py edit` still running?");
    dirty = false; toast(r.ok ? `Saved ${server.name}.` : `Saved ${server.name}, but the kit found problems: see Checks.`);
    if (r.problems?.length) showServerProblems(r.problems);
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = "worlds.json"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  dirty = false; toast("Downloaded worlds.json. Build it with: python starmap.py build worlds.json");
});
$("[data-build]").addEventListener("click", async () => {
  $("[data-save]").click();
  toast("Building…");
  const r = await fetch("/api/build", { method: "POST" }).then((x) => x.json()).catch(() => null);
  if (!r) return toast("Couldn't reach the kit: is `python starmap.py edit` still running?");
  if (!r.ok) { showServerProblems(r.error.split("\n").slice(1).map((l) => l.replace(/^\s*\d+\.\s*/, "")).filter(Boolean)); return toast("The build stopped: see Checks."); }
  const a = $("[data-preview-site]"); a.href = r.url; a.hidden = false;
  toast(`Built into ${r.out}. Open the site to look.`);
});
addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

// ---- the left column: site, sectors and their worlds ----------------------------------------------------------------
function sectorIds() { return data.sectors.length ? data.sectors.map((s) => slug(s.id || s.name)) : ["all"]; }
function list() {
  const box = $("[data-sectors]"), probs = problems(data);
  $("[data-pick-site]").setAttribute("aria-pressed", String(sel.type === "site"));
  const groups = data.sectors.length ? data.sectors : [{ id: "all", name: "Worlds", color: PALETTE[0] }];
  box.innerHTML = groups.map((s, si) => {
    const id = slug(s.id || s.name), ws = data.worlds.map((w, i) => [w, i]).filter(([w]) => slug(w.sector || sectorIds()[0]) === id);
    return `<div class="sector"><div class="sector-head"><input type="color" value="${esc(s.color || PALETTE[si % PALETTE.length])}" data-sc="${si}" aria-label="Sector colour">
      <input type="text" value="${esc(s.name)}" data-sn="${si}" aria-label="Sector name">${data.sectors.length > 1 ? `<button data-sdel="${si}" title="Remove this sector">×</button>` : ""}</div>
      ${ws.map(([w, i]) => `<button class="world" data-w="${i}" aria-pressed="${sel.type === "world" && sel.i === i}"><span class="dot" style="background:${esc(s.color || PALETTE[si % PALETTE.length])}"></span><span class="t">${esc(w.title || "(no title)")}</span>${probs.some((p) => p.bad && p.go?.i === i) ? '<span class="flag" title="Has a problem">!</span>' : ""}</button>`).join("")}
      <button class="add" data-wadd="${esc(id)}">+ World</button></div>`;
  }).join("");
}
$("[data-sectors]").addEventListener("click", (e) => {
  const w = e.target.closest("[data-w]"), add = e.target.closest("[data-wadd]"), del = e.target.closest("[data-sdel]");
  if (w) { sel = { type: "world", i: +w.dataset.w }; draw(); }
  if (add) {
    const t = `New world ${data.worlds.length + 1}`;
    data.worlds.push({ title: t, sector: add.dataset.wadd, tagline: "", planet: { kind: KINDS[data.worlds.length % 10], seed: slug(t) }, features: [], links: [] });
    sel = { type: "world", i: data.worlds.length - 1 }; changed(); draw();
    $("[data-f='title']")?.select();
  }
  if (del) {
    const si = +del.dataset.sdel, s = data.sectors[si], id = slug(s.id || s.name), n = data.worlds.filter((w) => slug(w.sector || "") === id).length;
    if (n && !confirm(`Remove the sector "${s.name}"? Its ${n} world${n === 1 ? "" : "s"} move to the first remaining sector.`)) return;
    data.sectors.splice(si, 1);
    const first = sectorIds()[0];
    for (const w of data.worlds) if (slug(w.sector || "") === id) w.sector = first;
    changed(); draw();
  }
});
$("[data-sectors]").addEventListener("input", (e) => {
  const n = e.target.dataset.sn, c = e.target.dataset.sc;
  if (n !== undefined) {
    const s = data.sectors[+n], old = slug(s.id || s.name);
    s.name = e.target.value;
    if (!s.idFixed) { s.id = slug(s.name); for (const w of data.worlds) if (slug(w.sector || "") === old) w.sector = s.id; }
    changed(); if (sel.type === "world") form();
  }
  if (c !== undefined) { data.sectors[+c].color = e.target.value; changed(); }
});
$("[data-add-sector]").addEventListener("click", () => {
  const n = data.sectors.length + 1;
  data.sectors.push({ id: `sector-${n}`, name: `Sector ${n}`, color: PALETTE[(n - 1) % PALETTE.length] }); changed(); draw();
});
$("[data-pick-site]").addEventListener("click", () => { sel = { type: "site" }; draw(); });

// ---- the middle: one form --------------------------------------------------------------------------------------------
const field = (label, key, value, attrs = "", hint = "") => `<label class="field"><span>${label}${hint ? ` <small>${hint}</small>` : ""}</span><input type="text" data-f="${key}" value="${esc(value)}" ${attrs}></label>`;
const area = (label, key, value, hint = "") => `<label class="field"><span>${label}${hint ? ` <small>${hint}</small>` : ""}</span><textarea data-f="${key}" rows="5">${esc(value)}</textarea></label>`;
const links = (arr, key) => `<div class="rows">${arr.map((l, j) => `<div class="row"><input data-l="${key}:${j}:label" value="${esc(l.label)}" placeholder="Label" aria-label="Link label"><input data-l="${key}:${j}:url" value="${esc(l.url)}" placeholder="https://..." aria-label="Link address"><button data-ldel="${key}:${j}" title="Remove">×</button></div>`).join("")}</div><button class="add" data-ladd="${key}">+ Link</button>`;

function form() {
  const box = $("[data-form]");
  if (sel.type === "site") {
    const s = data.site;
    s.credits ||= [];
    box.innerHTML = `<h2>The site</h2>
      <div class="grid2">${field("Title", "site.title", s.title)}${field("Line under the title", "site.tagline", s.tagline)}</div>
      ${area("Intro", "site.intro", s.intro, "under the map; also the page description for search engines")}
      <div class="grid2"><label class="field"><span>Theme</span><select data-f="site.theme">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}" ${s.theme === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label class="field"><span>One turn of the map <small>minutes</small></span><input type="number" min="1" max="60" step="0.5" data-f="site.turn_minutes" value="${esc(s.turn_minutes ?? 6)}"></label></div>
      <div class="grid2">${field("Small line above the title", "site.kicker", s.kicker ?? "Star map")}${field("Footer", "site.footer", s.footer)}</div>
      <h3>Links in the top bar</h3>${links(s.links ||= [], "site.links")}
      <h3>Credits page</h3><p class="hint">Leave empty for no credits page.</p>
      <div class="rows">${s.credits.map((c, j) => `<div class="row three"><input data-c="${j}:who" value="${esc(c.who)}" placeholder="What" aria-label="What is credited"><input data-c="${j}:what" value="${esc(c.what)}" placeholder="By whom" aria-label="By whom"><input data-c="${j}:licence" value="${esc(c.licence)}" placeholder="Licence" aria-label="Licence"><button data-cdel="${j}" title="Remove">×</button></div>`).join("")}</div>
      <button class="add" data-cadd>+ Credit</button>`;
    return;
  }
  const w = data.worlds[sel.i];
  if (!w) { sel = { type: "site" }; return form(); }
  const sizeVal = typeof w.size === "number" ? "custom" : w.size || "medium";
  box.innerHTML = `<h2>${esc(w.title || "Untitled world")}<span class="spacer"></span><button data-wup title="Move up">↑</button><button data-wdown title="Move down">↓</button><button class="danger" data-wdel>Remove</button></h2>
    <div class="grid2">${field("Title", "title", w.title, "required")}
      <label class="field"><span>Sector</span><select data-f="sector">${(data.sectors.length ? data.sectors : [{ id: "all", name: "Worlds" }]).map((s) => `<option value="${esc(slug(s.id || s.name))}" ${slug(w.sector || sectorIds()[0]) === slug(s.id || s.name) ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label></div>
    ${field("Tagline", "tagline", w.tagline, "", "one short line")}
    ${area("Description", "description", w.description, "a blank line starts a new paragraph")}
    <div class="grid2">${field("Status", "status", w.status, 'list="statuses"', "e.g. Out now")}
      <label class="field"><span>Size on the map</span><select data-f="size">${[...SIZES, "custom"].map((k) => `<option ${sizeVal === k ? "selected" : ""}>${k}</option>`).join("")}</select></label></div>
    ${sizeVal === "custom" ? `<label class="field"><span>Size in pixels <small>40 to 110</small></span><input type="number" min="40" max="110" data-f="sizepx" value="${esc(w.size)}"></label>` : ""}
    <datalist id="statuses"><option>Out now</option><option>In development</option><option>Prototype</option><option>Coming soon</option><option>Early access</option></datalist>
    <h3>Planet</h3>
    <div class="grid2"><label class="field"><span>Kind</span><select data-f="planet.kind">${KINDS.map((k) => `<option ${w.planet.kind === k ? "selected" : ""}>${k}</option>`).join("")}</select></label>
      ${field("Seed", "planet.seed", w.planet.seed ?? slug(w.title), "", "any word: same word, same planet")}</div>
    <div class="grid2"><label class="field"><span>Colour bands <small>0 = smooth</small></span><input type="number" min="0" max="12" data-f="planet.steps" value="${esc(w.planet.steps ?? 0)}"></label>
      ${field("Own texture instead", "texture", w.texture, "", "an image path next to worlds.json")}</div>
    <label class="check"><input type="checkbox" data-f="cluster" ${w.cluster ? "checked" : ""}> A collection: draw it as a ringed giant</label>
    ${w.cluster ? `<label class="field"><span>What's inside <small>one per line</small></span><textarea data-f="members" rows="4">${esc((w.members || []).join("\n"))}</textarea></label>` : ""}
    <h3>Features <small>(they orbit the planet when you hover it)</small></h3>
    <div class="chips">${w.features.map((f, j) => `<span class="chip">${esc(f)}<button data-fdel="${j}" aria-label="Remove ${esc(f)}">×</button></span>`).join("")}</div>
    <div class="row"><input data-fnew placeholder="Add a feature and press Enter" aria-label="New feature"><span></span><button data-fadd>Add</button></div>
    <h3>Picture and links</h3>
    ${field("Screenshot or cover", "image", w.image, "", "an image path next to worlds.json, or a web address")}
    ${links(w.links, "links")}
    <h3>Page address</h3>
    ${field("Id", "id", w.id || "", `placeholder="${esc(slug(w.title))}"`, `worlds/<id>/ · made from the title if empty`)}`;
}

function setPath(obj, path, v) { const ks = path.split("."); let o = obj; for (const k of ks.slice(0, -1)) o = o[k] ||= {}; o[ks.at(-1)] = v; }
$("[data-form]").addEventListener("input", (e) => {
  const t = e.target, f = t.dataset.f;
  const w = sel.type === "world" ? data.worlds[sel.i] : null;
  if (f) {
    if (f.startsWith("site.")) setPath(data, f, f === "site.turn_minutes" ? Number(t.value) : t.value);
    else if (f === "size") { w.size = t.value === "custom" ? 68 : t.value; form(); }
    else if (f === "sizepx") w.size = Number(t.value);
    else if (f === "cluster") { w.cluster = t.checked; form(); }
    else if (f === "members") w.members = t.value.split("\n").map((s) => s.trim()).filter(Boolean);
    else if (f === "planet.steps") w.planet.steps = Number(t.value) || 0;
    else setPath(w, f, t.value);
    if (f === "title" && w) { const h = $("[data-form] h2"); if (h) h.firstChild.textContent = t.value || "Untitled world"; }
    if (w && (f.startsWith("planet") || f === "cluster")) planet();
  }
  const l = t.dataset.l;
  if (l) { const [key, j, part] = l.split(":"); const arr = key === "links" ? w.links : data.site.links; arr[+j][part] = t.value; }
  const c = t.dataset.c;
  if (c) { const [j, part] = c.split(":"); data.site.credits[+j][part] = t.value; }
  changed();
});
$("[data-form]").addEventListener("change", (e) => { if (e.target.matches("select")) e.target.dispatchEvent(new Event("input", { bubbles: true })); });
$("[data-form]").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const w = sel.type === "world" ? data.worlds[sel.i] : null;
  const arrOf = (key) => (key === "links" ? w.links : data.site.links);
  if (b.dataset.ladd) arrOf(b.dataset.ladd).push({ label: "", url: "" });
  else if (b.dataset.ldel) { const [key, j] = b.dataset.ldel.split(":"); arrOf(key).splice(+j, 1); }
  else if (b.hasAttribute("data-cadd")) data.site.credits.push({ who: "", what: "", licence: "" });
  else if (b.dataset.cdel) data.site.credits.splice(+b.dataset.cdel, 1);
  else if (b.dataset.fdel) w.features.splice(+b.dataset.fdel, 1);
  else if (b.hasAttribute("data-fadd")) { const v = $("[data-fnew]").value.trim(); if (!v) return; w.features.push(v); }
  else if (b.hasAttribute("data-wdel")) { if (!confirm(`Remove "${w.title}"?`)) return; data.worlds.splice(sel.i, 1); sel = data.worlds.length ? { type: "world", i: Math.max(0, sel.i - 1) } : { type: "site" }; }
  else if (b.hasAttribute("data-wup") || b.hasAttribute("data-wdown")) {
    const j = sel.i + (b.hasAttribute("data-wup") ? -1 : 1); if (j < 0 || j >= data.worlds.length) return;
    [data.worlds[sel.i], data.worlds[j]] = [data.worlds[j], data.worlds[sel.i]]; sel.i = j;
  } else return;
  changed(); draw();
  if (b.hasAttribute("data-fadd")) $("[data-fnew]")?.focus();
});
$("[data-form]").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("[data-fnew]")) { e.preventDefault(); $("[data-fadd]").click(); } });

// ---- the right: planet preview and checks ----------------------------------------------------------------------------
let spinT = 0, spinRaf = 0, surf = null, surfKey = "";
function planet() {
  const cv = $("[data-planet]"), x = cv.getContext("2d"), cap = $("[data-planet-cap]");
  x.clearRect(0, 0, cv.width, cv.height);
  const w = sel.type === "world" ? data.worlds[sel.i] : null;
  if (!w) { cap.textContent = "Pick a world to see its planet."; return; }
  const kind = KINDS.includes(w.planet.kind) ? w.planet.kind : w.cluster ? "gas" : "rock";
  const key = `${kind}|${w.planet.seed || slug(w.title)}|${w.planet.steps || 0}`;
  if (key !== surfKey) { surf = makeSurface({ kind, seed: w.planet.seed || slug(w.id || w.title), steps: w.planet.steps || 0, width: 192, height: 96 }); surfKey = key; }
  const img = renderSphere(surf, { size: 80, rot: spinT, ring: w.cluster ? 0.55 : 0, shadeSteps: 4 });
  const tmp = new OffscreenCanvas(80, 80); tmp.getContext("2d").putImageData(new ImageData(img.data, 80, 80), 0, 0);
  x.imageSmoothingEnabled = false; x.drawImage(tmp, 0, 0, 160, 160);
  cap.textContent = w.texture ? `${kind} · your texture is used on the site` : `${kind} · seed "${w.planet.seed || slug(w.id || w.title)}"`;
}
// still by default; "Turn slowly" spins it once a minute
$("[data-spin]").addEventListener("change", (e) => {
  cancelAnimationFrame(spinRaf);
  if (!e.target.checked) return;
  let last = performance.now();
  const tick = (now) => { spinT = (spinT + (now - last) / 60000) % 1; last = now; planet(); spinRaf = requestAnimationFrame(tick); };
  spinRaf = requestAnimationFrame(tick);
});
function checks() {
  const ps = problems(data), bad = ps.filter((p) => p.bad).length, el = $("[data-count]");
  el.textContent = bad ? `${bad} to fix` : ps.length ? `${ps.length} note${ps.length === 1 ? "" : "s"}` : "all clear";
  el.className = `count ${bad ? "bad" : "ok"}`;
  $("[data-problems]").innerHTML = ps.map((p, k) => `<li class="${p.bad ? "bad" : "warn"}">${p.go ? `<button data-go="${k}">${esc(p.text)}</button>` : esc(p.text)}</li>`).join("")
    || "<li class=\"clear\">Nothing to fix. Save, then build.</li>";
  $("[data-problems]").onclick = (e) => { const b = e.target.closest("[data-go]"); if (b) { sel = { ...ps[+b.dataset.go].go }; draw(); } };
}
function showServerProblems(lines) { $("[data-problems]").innerHTML = lines.map((l) => `<li class="bad">${esc(l)}</li>`).join(""); }
function draw() { list(); form(); planet(); checks(); }

function toast(t) { const el = $("[data-toast]"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 4200); }

// ---- start: the kit's own server if it's there, else the last copy or the example -------------------------------------
(async () => {
  try {
    const r = await fetch("/api/worlds", { cache: "no-store" });
    if (r.ok && r.headers.get("x-star-map-kit")) {
      server = { name: r.headers.get("x-star-map-kit") };
      $("[data-build]").hidden = false;
      $("[data-save]").textContent = "Save";
      $("[data-mode-note]").innerHTML = `Editing <code>${esc(server.name)}</code> on your computer: Save writes it, Build makes the site.`;
      use(await r.json(), server.name);
      return;
    }
  } catch { /* not served by the kit */ }
  $("[data-mode-note]").innerHTML = "Working on a copy in this browser. Save downloads <code>worlds.json</code>; build it with <code>python starmap.py build worlds.json</code>. Run <code>python starmap.py edit worlds.json</code> to save and build from here.";
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE) || "null"); } catch { /* ignore */ }
  use(saved || structuredClone(EXAMPLE), saved ? "Your last map (kept in this browser)" : "Example worlds");
})();
