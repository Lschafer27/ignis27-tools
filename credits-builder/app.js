// Credits Builder: the page. Logic is in core.js. MIT licence, Ignis27 Studios.
import { isLicenceFile, analysePack, buildCredits } from "./core.js";
import { listZip, readZipEntry } from "../shared/unzip.js";

const $ = (s) => document.querySelector(s);
const STORE = "ignis-credits-edits";
const packs = new Map();   // id -> pack record
let filter = "all";
const edits = JSON.parse(localStorage.getItem(STORE) || "{}");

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
  const texts = [];
  try {
    for (const e of listZip(buf)) {
      if (e.dir || !isLicenceFile(e.name, e.size)) continue;
      try { texts.push({ path: e.name, text: await textOf(await readZipEntry(buf, e)) }); } catch { /* unreadable entry: skip */ }
      if (texts.length >= 8) break;
    }
  } catch (err) { toast(`${name}: ${err.message}`); }
  return texts;
}

/** files: [{ path: "Root/Pack/x.txt", file }] from a folder pick or drop. */
async function addFolderFiles(files) {
  const byPack = new Map();
  for (const f of files) {
    const parts = f.path.split("/").filter(Boolean);
    if (parts.length < 2) continue;
    if (/\.zip$/i.test(parts[parts.length - 1]) && parts.length === 2) { byPack.set(parts[1], { zip: f.file, texts: [] }); continue; }
    const pack = parts.length >= 3 ? parts[1] : parts[0];
    if (!byPack.has(pack)) byPack.set(pack, { texts: [] });
    if (isLicenceFile(f.path, f.file.size) && byPack.get(pack).texts.length < 8)
      byPack.get(pack).texts.push({ path: parts.slice(1).join("/"), file: f.file });
  }
  for (const [name, p] of byPack) {
    const texts = p.zip ? await readZip(name, p.zip) : await Promise.all(p.texts.map(async (t) => ({ path: t.path, text: await textOf(t.file) })));
    add(name, texts);
  }
  render();
}

async function addZips(list) {
  for (const f of list) if (/\.zip$/i.test(f.name)) add(f.name, await readZip(f.name, f));
  render();
}

function add(name, texts, demo = false) {
  if (!demo) for (const [id, q] of packs) if (q.demo) packs.delete(id);   // real packs replace the samples
  const p = analysePack(name, texts);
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
    <label><span>link</span><input type="text" value="${esc(p.link)}" placeholder="https://..." data-e="link"></label>
    <label><span>licence</span><input type="text" value="${esc(p.licence)}" placeholder="unknown" data-e="licence"></label>
    <label><span>credit</span><select data-e="credit">${Object.entries(CREDIT).map(([k, v]) => `<option value="${k}" ${p.credit === k ? "selected" : ""}>${v}</option>`).join("")}</select>
      <em class="comm">sale: ${COMM[p.commercial].toLowerCase()}</em></label>
  </div>
  ${p.warnings.length ? `<p class="scrawl">${esc(p.warnings[0])}</p>` : ""}
  <details class="why"><summary>Why?</summary>
    ${p.evidence ? `<p class="ev">“${esc(p.evidence)}”</p>` : "<p>No licence text was found in this pack.</p>"}
    ${p.warnings.length > 1 ? `<ul class="warns">${p.warnings.slice(1).map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
    ${p.files.length ? `<p class="read">Read: ${p.files.map(esc).join(", ")}</p>` : ""}
  </details>
</article>`;
  }).join("");
  preview();
}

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
  preview();
});

// ---- output ------------------------------------------------------------------------------------------------------
const output = () => buildCredits([...packs.values()], { title: $("[data-title]").value || "Credits", includeOptional: $("[data-optional]").checked });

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

loadSamples();
