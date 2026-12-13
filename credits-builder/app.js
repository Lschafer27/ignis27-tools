// Credits Builder: the page. Logic is in core.js. MIT licence, Ignis27 Studios.
import { isLicenceFile, analysePack, buildCredits, manualPack, KINDS } from "./core.js";
import { listZip, readZipEntry } from "../shared/unzip.js";

const $ = (s) => document.querySelector(s);
const STORE = "ignis-credits-edits";
const packs = new Map();   // id -> pack record
let filter = "all";
const edits = JSON.parse(localStorage.getItem(STORE) || "{}");
const MANUAL = "ignis-credits-manual";
const saveManual = () => localStorage.setItem(MANUAL, JSON.stringify([...packs.values()].filter((p) => p.manual)));

const SAMPLES = [
  ["Forest_Tiles_v1.2", "Forest Tiles by Ana Ruiz\nhttps://anaruiz.itch.io\n\nLicensed under Creative Commons Attribution 4.0 (CC BY 4.0)."],
  ["kenney_ui-pack", "UI Pack by Kenney (www.kenney.nl)\n\nLicense: (Creative Commons Zero, CC0)\nThis content is free to use in personal, educational and commercial projects."],
  ["Retro_Music_Loops", "Retro Music Loops\nMade by Tobias Lind\n\nYou can use these loops in commercial and non-commercial games.\nPlease credit me if you use them!\nYou may not resell the loops."],
  ["Cute_Monsters_NC", "Cute Monsters by pixelpeach (https://pixelpeach.itch.io)\nThese sprites are for personal use only. Contact me for a commercial licence."],
  ["Dungeon_Props_SA", "Dungeon Props - OpenGameArt\nhttps://opengameart.org/users/stonemason\nLicense: CC-BY-SA 3.0"],
  ["mystery_sfx", ""],
];

// ---- reading packs -----------------------------------------------------------------------------------------------
async function textOf(blobOrBytes) {
  const bytes = blobOrBytes instanceof Uint8Array ? blobOrBytes : new Uint8Array(await blobOrBytes.arrayBuffer());
  return new TextDecoder("utf-8").decode(bytes.subarray(0, 60000)).replace(/<[^>]+>/g, " ");
}

async function readZip(name, file) {
  const buf = await file.arrayBuffer();
  const texts = [], names = [];
  try {
    const all = listZip(buf);
    names.push(...all.filter((e) => !e.dir).map((e) => e.name));
    for (const e of all) {
      if (e.dir || !isLicenceFile(e.name, e.size)) continue;
      try { texts.push({ path: e.name, text: await textOf(await readZipEntry(buf, e)) }); } catch { /* unreadable entry: skip */ }
      if (texts.length >= 8) break;
    }
  } catch (err) { toast(`${name}: ${err.message}`); }
  return { texts, names };
}

/** files: [{ path: "Root/Pack/x.txt", file }] from a folder pick or drop. */
async function addFolderFiles(files) {
  const byPack = new Map();
  for (const f of files) {
    const parts = f.path.split("/").filter(Boolean);
    if (parts.length < 2) continue;
    if (/\.zip$/i.test(parts[parts.length - 1]) && parts.length === 2) { byPack.set(parts[1], { zip: f.file, texts: [] }); continue; }
    const pack = parts.length >= 3 ? parts[1] : parts[0];
    if (!byPack.has(pack)) byPack.set(pack, { texts: [], names: [] });
    byPack.get(pack).names.push(f.path);
    if (isLicenceFile(f.path, f.file.size) && byPack.get(pack).texts.length < 8)
      byPack.get(pack).texts.push({ path: parts.slice(1).join("/"), file: f.file });
  }
  for (const [name, p] of byPack) {
    if (p.zip) { const z = await readZip(name, p.zip); add(name, z.texts, false, z.names); continue; }
    add(name, await Promise.all(p.texts.map(async (t) => ({ path: t.path, text: await textOf(t.file) }))), false, p.names);
  }
  render();
}

async function addZips(list) {
  for (const f of list) if (/\.zip$/i.test(f.name)) { const z = await readZip(f.name, f); add(f.name, z.texts, false, z.names); }
  render();
}

function add(name, texts, demo = false, names = []) {
  if (!demo) for (const [id, q] of packs) if (q.demo) packs.delete(id);   // real packs replace the samples
  const p = analysePack(name, texts, names);
  p.demo = demo;
  Object.assign(p, edits[p.id] || {});
  packs.set(p.id, p);
}

for (const inp of document.querySelectorAll("[data-folder]")) inp.addEventListener("change", (e) => {
  addFolderFiles([...e.target.files].map((file) => ({ path: file.webkitRelativePath || file.name, file })));
  e.target.value = "";
});
$("[data-zips]").addEventListener("change", (e) => { addZips([...e.target.files]); e.target.value = ""; });
function loadSamples() {
  for (const [name, text] of SAMPLES) add(name, text ? [{ path: "LICENSE.txt", text }] : [], true);
  render();
}
$("[data-demo]").addEventListener("click", loadSamples);

// drag and drop: folders (walked recursively) and zips
window.addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("dragging"); });
window.addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("dragging"); });
window.addEventListener("drop", async (e) => {
  e.preventDefault();
  document.body.classList.remove("dragging");
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  const zips = [], files = [];
  const walk = (entry, path) => new Promise((done) => {
    if (entry.isFile) return entry.file((f) => { files.push({ path: path + entry.name, file: f }); done(); }, done);
    const reader = entry.createReader(), all = [];
    const more = () => reader.readEntries(async (batch) => {
      if (!batch.length) { for (const c of all) await walk(c, path + entry.name + "/"); return done(); }
      all.push(...batch); more();
    }, done);
    more();
  });
  for (const en of entries) {
    if (en.isFile && /\.zip$/i.test(en.name)) zips.push(await new Promise((r) => en.file(r)));
    else if (en.isDirectory) await walk(en, "");
  }
  if (files.length) await addFolderFiles(files);
  if (zips.length) await addZips(zips);
});

// ---- table -------------------------------------------------------------------------------------------------------
const CREDIT = { required: "Required", asked: "Asked", optional: "Optional", unknown: "Unknown" };
const COMM = { yes: "Allowed", no: "Not allowed", unknown: "Unclear" };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function matches(p) {
  return filter === "all" || (filter === "credit" && (p.credit === "required" || p.credit === "asked")) ||
    (filter === "warn" && p.warnings.length) || (filter === "nc" && p.commercial === "no") || (filter === "unknown" && (p.credit === "unknown" || p.commercial === "unknown"));
}

function render() {
  const list = [...packs.values()].sort((a, b) => a.name.localeCompare(b.name));
  $("[data-empty]").hidden = list.length > 0;
  $("[data-main]").hidden = !list.length;
  $("[data-export]").hidden = !list.length;
  const n = (f) => list.filter(f).length;
  const chips = [
    ["all", "", list.length, "packs"],
    ["credit", "", n((p) => p.credit === "required" || p.credit === "asked"), "need credit"],
    ["nc", "bad", n((p) => p.commercial === "no"), "non-commercial"],
    ["warn", "warn", n((p) => p.warnings.length), "with warnings"],
    ["unknown", "warn", n((p) => p.credit === "unknown" || p.commercial === "unknown"), "unclear"],
  ];
  $("[data-summary]").innerHTML = chips.map(([id, cls, count, label]) =>
    `<button class="${cls}" data-f="${id}" aria-pressed="${filter === id}"><b>${count}</b>${label}</button>`).join("");
  $("[data-rows]").innerHTML = list.map((p) => {
    const [stamp, cls] = p.commercial === "no" ? ["Not for sale", "bad"] : p.credit === "unknown" || p.commercial === "unknown" ? ["Unclear", "warn"]
      : p.credit === "required" || p.credit === "asked" ? ["Credit owed", "owe"] : ["Free to use", "ok"];
    return `<article class="card ${cls}${p.include ? "" : " excluded"}${matches(p) ? "" : " is-hidden"}" data-id="${esc(p.id)}">
  <header><label class="inc" title="Put this pack in the credits"><input type="checkbox" ${p.include ? "checked" : ""} data-e="include" aria-label="Include ${esc(p.name)}"></label>
    <input class="nm" type="text" value="${esc(p.name)}" data-e="name" aria-label="Pack name"><span class="stamp">${stamp}</span></header>
  <div class="lines">
    <label><span>by</span><input type="text" value="${esc(p.creator)}" placeholder="who made it?" data-e="creator"></label>
    <label><span>type</span><select data-e="kind">${KINDS.map((k) => `<option ${(p.kind || "Other") === k ? "selected" : ""}>${k}</option>`).join("")}</select></label>
    <label><span>link</span><input type="text" value="${esc(p.link)}" placeholder="https://..." data-e="link"></label>
    <label><span>licence</span><input type="text" value="${esc(p.licence)}" placeholder="unknown" data-e="licence"></label>
    <label><span>credit</span><select data-e="credit">${Object.entries(CREDIT).map(([k, v]) => `<option value="${k}" ${p.credit === k ? "selected" : ""}>${v}</option>`).join("")}</select>
      <em class="comm">sale: ${COMM[p.commercial].toLowerCase()}</em></label>
    <label><span>note</span><input type="text" value="${esc(p.note)}" placeholder="e.g. title music (optional)" data-e="note"></label>
  </div>
  ${(p.credit === "required" || p.credit === "asked") && !String(p.creator || "").trim() ? `<p class="scrawl owed">Credit is owed but nobody is named: fill in "by".</p>` : ""}
  ${p.warnings.length ? `<p class="scrawl">${esc(p.warnings[0])}</p>` : ""}
  <details class="why"><summary>Why?</summary>
    ${p.evidence ? `<p class="ev">“${esc(p.evidence)}”</p>` : "<p>No licence text was found in this pack.</p>"}
    ${p.warnings.length > 1 ? `<ul class="warns">${p.warnings.slice(1).map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
    ${p.files.length ? `<p class="read">Read: ${p.files.map(esc).join(", ")}</p>` : ""}
    ${p.manual ? `<p><button class="link-btn" data-remove>Remove this card</button></p>` : ""}
  </details>
</article>`;
  }).join("");
  preview();
}

function rerenderKeepFocus(id, k) {
  render();
  const el = document.querySelector(`.card[data-id="${CSS.escape(id)}"] [data-e="${k}"]`);
  if (!el) return;
  el.focus();
  if (el.type === "text") el.setSelectionRange(el.value.length, el.value.length);
}
$("[data-rows]").addEventListener("change", (e) => { if (e.target.matches("select[data-e]")) e.target.dispatchEvent(new Event("input", { bubbles: true })); });
$("[data-rows]").addEventListener("click", (e) => {
  const b = e.target.closest("[data-remove]");
  if (!b) return;
  packs.delete(b.closest(".card").dataset.id); saveManual(); render();
});

// ---- packs added by hand ------------------------------------------------------------------------------------------
$("[data-kinds]").innerHTML = KINDS.map((k) => "<option>" + k + "</option>").join("");
$("[data-manual-open]").addEventListener("click", () => { $("[data-manual-form]").reset(); $("[data-manual]").showModal(); });
$("[data-manual]").addEventListener("close", () => {
  if ($("[data-manual]").returnValue !== "add") return;
  const f = new FormData($("[data-manual-form]")), v = (k) => String(f.get(k) || "").trim();
  if (!v("name")) return;
  for (const [id, q] of packs) if (q.demo) packs.delete(id);
  const p = manualPack({ name: v("name"), creator: v("creator"), link: v("link"), kind: v("kind"), licence: v("licence"), credit: v("credit") });
  packs.set(p.id, p); saveManual(); render();
  toast("Added " + p.name);
});
function loadManual() { try { for (const p of JSON.parse(localStorage.getItem(MANUAL) || "[]")) packs.set(p.id, p); } catch { /* ignore */ } }

$("[data-summary]").addEventListener("click", (e) => {
  const b = e.target.closest("[data-f]");
  if (!b) return;
  filter = b.dataset.f;
  render();
});

$("[data-rows]").addEventListener("input", (e) => {
  const el = e.target.closest("[data-e]"), tr = e.target.closest(".card");
  if (!el || !tr) return;
  const p = packs.get(tr.dataset.id), k = el.dataset.e;
  p[k] = el.type === "checkbox" ? el.checked : el.value;
  (edits[p.id] ||= {})[k] = p[k];
  localStorage.setItem(STORE, JSON.stringify(edits));
  if (k === "include") tr.classList.toggle("excluded", !p.include);
  if (p.manual) saveManual();
  const owes = (p.credit === "required" || p.credit === "asked") && !String(p.creator || "").trim();
  if (owes !== !!tr.querySelector(".owed")) { rerenderKeepFocus(p.id, k); return; }
  preview();
});

// ---- output ------------------------------------------------------------------------------------------------------
const output = () => buildCredits([...packs.values()], { title: $("[data-title]").value || "Credits", includeOptional: $("[data-optional]").checked, byType: $("[data-bytype]").checked });

function preview() {
  const html = output().html;
  $("[data-preview]").innerHTML = html.slice(html.indexOf("<h1>"), html.lastIndexOf("</body>"));
  if (document.body.classList.contains("rolling")) setRoll(true);
}

// ---- the projector: still by default; Roll scrolls the credits slowly and loops until stopped -------------------
const rollBtn = $("[data-roll-btn]");
function setRoll(on) {
  const frame = $("[data-frame]"), roll = $("[data-roll]");
  document.body.classList.toggle("rolling", on);
  rollBtn.setAttribute("aria-pressed", String(on));
  rollBtn.textContent = on ? "■ Stop" : "▶ Roll";
  if (!on) return;
  frame.scrollTop = 0;
  const from = frame.clientHeight, to = roll.scrollHeight;
  roll.style.setProperty("--from", from + "px");
  roll.style.setProperty("--to", -to + "px");
  roll.style.setProperty("--dur", Math.round((from + to) / 28) + "s");   // about 28 px a second
  roll.style.animation = "none"; void roll.offsetWidth; roll.style.animation = "";
}
rollBtn.addEventListener("click", () => setRoll(!document.body.classList.contains("rolling")));
$("[data-title]").addEventListener("input", preview);
$("[data-optional]").addEventListener("change", preview);
$("[data-bytype]").addEventListener("change", preview);

const TYPES = { html: ["text/html", "credits.html"], md: ["text/markdown", "CREDITS.md"], txt: ["text/plain", "credits.txt"], csv: ["text/csv", "licence-report.csv"] };
document.querySelectorAll("[data-dl]").forEach((b) => b.addEventListener("click", () => {
  const [type, name] = TYPES[b.dataset.dl];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([output()[b.dataset.dl]], { type }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}));
$("[data-copy]").addEventListener("click", () => navigator.clipboard?.writeText(output().md).then(() => toast("Markdown copied")));

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg; t.setAttribute("role", "status");
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

loadManual();
if (packs.size) render(); else loadSamples();
