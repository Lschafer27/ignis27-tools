// Storefront Maker: the page. Layout and words are in core.js; this file reads the pack and paints. MIT licence, Ignis27 Studios.
import { THEMES, FONTS, COVER_SIZES, gifLayout, isImagePath, prettyName, groupPaths, packTitle, sizeVariants, detectFrames, showBox, gridGuess, spread,
  gridLayout, coverLayout, contactPages, subtitle, listingText } from "./core.js";
import { demoPack } from "./demo.js";
import { listZip, readZipEntry } from "../shared/unzip.js";
import { makeZip } from "../shared/zip.js";
import { encodeGif } from "../planet-forge/core.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const MAX_FILES = 3000, MAX_SIDE = 8192;

let recs = [], groups = [];        // recs: { path, name, src (canvas), w, h, box, auto }
const st = { theme: "ember", font: "serif", width: 1280, per: 48, labels: true, panels: true, size: "itch", bg: null, logo: null };
const pins = new Set();            // rec indexes pinned to the cover by hand

// ---- reading -----------------------------------------------------------------------------------------------------
function dataOf(src) {
  const c = document.createElement("canvas"); c.width = src.width; c.height = src.height;
  const x = c.getContext("2d"); x.drawImage(src, 0, 0);
  return { canvas: c, img: x.getImageData(0, 0, c.width, c.height) };
}
async function decode(path, blob) {
  try {
    const bmp = await createImageBitmap(blob);
    if (bmp.width > MAX_SIDE || bmp.height > MAX_SIDE) return null;
    const { canvas, img } = dataOf(bmp);
    return record(path, canvas, img);
  } catch { return null; }
}
function record(path, canvas, img) {
  const auto = detectFrames(img);
  return { path, name: prettyName(path), src: canvas, w: img.width, h: img.height, auto, box: showBox(img, auto.fw, auto.fh) };
}
/** items: [{ path, blob }] -> loads them as the pack (replacing what was there). */
async function loadPack(items, note) {
  items = items.filter((f) => isImagePath(f.path)).sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
  if (!items.length) { info("No images found there (PNG, GIF, WebP, JPG or BMP)."); return; }
  // the same sprites in several size folders: keep the biggest of each, once
  const v = sizeVariants(items.map((f) => f.path));
  items = v.keep.map((i) => items[i]);
  const skipped = Math.max(0, items.length - MAX_FILES);
  items = items.slice(0, MAX_FILES);
  info(`Reading ${items.length} images…`);
  const out = [];
  for (let i = 0; i < items.length; i += 24) {
    out.push(...(await Promise.all(items.slice(i, i + 24).map((f) => decode(f.path, f.blob)))));
    info(`Reading ${Math.min(i + 24, items.length)} / ${items.length} images…`);
  }
  start(out.filter(Boolean), note, skipped + out.filter((r) => !r).length, v);
}
let variants = null;   // { sizes, chosen, dropped } when the pack repeats itself in several sizes
function start(list, note, skipped = 0, v = null) {
  recs = list; pins.clear(); variants = v?.dropped ? v : null;
  groups = groupPaths(recs.map((r) => r.path)).map((g) => ({ ...g, include: true, cover: false, fw: 0, fh: 0 }));
  // the cover's rows: groups with a few sprites first (a row of one or two looks empty), up to 4, in shelf order
  const full = groups.filter((g) => g.items.length >= 3);
  (full.length ? full : groups).slice(0, 4).forEach((g) => (g.cover = true));
  const named = packTitle(recs.map((r) => r.path), "");
  $("[data-title]").value = named || "My Asset Pack";
  if (!named && note !== "Demo pack") setTimeout(() => { const t = $("[data-title]"); t.focus(); t.select(); }, 0);
  $("[data-empty]").hidden = true; $("[data-work]").hidden = false;
  $$("[data-need]").forEach((e) => (e.hidden = false));
  info(`${note ? note + " · " : ""}${recs.length} images in ${groups.length} ${groups.length === 1 ? "group" : "groups"}${variants ? ` · each comes in ${variants.sizes.length} sizes (${variants.sizes.join(", ")}): showing ${variants.chosen}` : ""}${skipped ? ` · ${skipped} skipped (unreadable, too big, or past ${MAX_FILES})` : ""}${named || note === "Demo pack" ? "" : " · type the pack’s name on the sign"}`);
  groupList(); render();
}
function info(t) { const e = $("[data-info]"); e.hidden = false; e.textContent = t; }

async function zipItems(file) {
  const buf = await file.arrayBuffer(), root = file.name.replace(/\.zip$/i, ""), out = [];
  for (const e of listZip(buf)) {
    if (e.dir || !isImagePath(e.name)) continue;
    try { out.push({ path: `${root}/${e.name}`, blob: new Blob([await readZipEntry(buf, e)]) }); } catch { /* unreadable entry: skip */ }
  }
  return out;
}
async function fromFiles(files) {
  const items = [];
  for (const f of files) {
    const path = f.webkitRelativePath || f.path || f.name;
    if (/\.zip$/i.test(f.name)) { try { items.push(...(await zipItems(f))); } catch (err) { info(`${f.name}: ${err.message}`); } }
    else items.push({ path: path.includes("/") ? path : `Images/${path}`, blob: f });
  }
  await loadPack(items);
}
for (const inp of document.querySelectorAll("[data-folder]")) inp.addEventListener("change", (e) => { fromFiles([...e.target.files]); e.target.value = ""; });
$("[data-files]").addEventListener("change", (e) => fromFiles([...e.target.files]));
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("dragging"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("dragging"); });
addEventListener("drop", async (e) => {
  e.preventDefault(); document.body.classList.remove("dragging");
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean), files = [];
  const walk = (entry, path) => new Promise((done) => {
    if (entry.isFile) return entry.file((f) => { files.push(Object.assign(f, { path: path + entry.name })); done(); }, done);
    const reader = entry.createReader(), all = [];
    const more = () => reader.readEntries(async (batch) => {
      if (!batch.length) { for (const c of all) await walk(c, path + entry.name + "/"); return done(); }
      all.push(...batch); more();
    }, done);
    more();
  });
  for (const en of entries) await walk(en, "");
  if (files.length) fromFiles(files);
});
function loadDemo() {
  const list = demoPack().map(({ path, img }) => {
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    c.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
    return record(path, c, img);
  });
  start(list, "Demo pack");
  $("[data-title]").value = "Ignis27 Demo Pack";
  render();
}
$("[data-demo]").addEventListener("click", loadDemo);

// ---- groups --------------------------------------------------------------------------------------------------------
function groupList() {
  const ol = $("[data-groups]"); ol.textContent = "";
  groups.forEach((g) => {
    const li = document.createElement("li"); li.classList.toggle("off", !g.include);
    const sheets = g.items.filter((i) => recs[i].box.frames > 1).length;
    li.innerHTML = `<div class="plank"></div><div class="price-tag"><div class="g-top"><input type="checkbox" aria-label="Include"><input type="text" spellcheck="false" aria-label="Group name"><span class="count"></span></div>
      <div class="g-meta"><label><input type="checkbox"> Cover</label><span>Frame</span><input type="number" min="0" max="2048" aria-label="Frame width" placeholder="auto">×<input type="number" min="0" max="2048" aria-label="Frame height" placeholder="auto"><span class="sheets-note"></span></div></div>`;
    const [inc, name] = li.querySelectorAll(".g-top input"), [cov, fw, fh] = li.querySelectorAll(".g-meta input");
    inc.checked = g.include; name.value = g.label; cov.checked = g.cover;
    li.querySelector(".g-top .count").textContent = g.items.length;
    stock(li.querySelector(".plank"), g);
    fw.value = g.fw || ""; fh.value = g.fh || "";
    li.querySelector(".sheets-note").textContent = sheets ? `${sheets} sheet${sheets > 1 ? "s" : ""}: first frame` : "";
    inc.addEventListener("change", () => { g.include = inc.checked; li.classList.toggle("off", !g.include); render(); });
    name.addEventListener("input", () => { g.label = name.value; render(); });
    cov.addEventListener("change", () => {
      if (cov.checked && groups.filter((x) => x.cover).length >= 4) { cov.checked = false; info("The cover has room for 4 rows: untick one first."); return; }
      g.cover = cov.checked; render();
    });
    const reframe = () => {
      g.fw = Number(fw.value) || 0; g.fh = Number(fh.value) || 0;
      for (const i of g.items) {
        const r = recs[i], img = r.src.getContext("2d").getImageData(0, 0, r.w, r.h);
        r.box = g.fw || g.fh ? showBox(img, g.fw || r.w, g.fh || r.h) : showBox(img, r.auto.fw, r.auto.fh);
      }
      stock(li.querySelector(".plank"), g); render();
    };
    fw.addEventListener("change", reframe); fh.addEventListener("change", reframe);
    ol.append(li);
  });
}

/** Stands the group's sprites on its shelf, feet on the plank: whole-number scaling keeps pixel art crisp. */
function stock(plank, g) {
  plank.textContent = "";
  const pinned = g.items.filter((i) => pins.has(i));
  const items = [...pinned, ...spread(g.items.filter((i) => !pins.has(i)), Math.max(0, 10 - pinned.length))].slice(0, Math.max(10, pinned.length));
  for (const i of items) {
    const b = recs[i].box, fit = Math.min(64 / b.h, 72 / b.w), k = fit >= 1 ? Math.min(4, Math.floor(fit)) : fit;
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(b.w * k)); c.height = Math.max(1, Math.round(b.h * k));
    const x = c.getContext("2d"); x.imageSmoothingEnabled = k < 1;
    x.drawImage(recs[i].src, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
    c.title = `${recs[i].name}: click to ${pins.has(i) ? "unpin it from" : "pin it to"} the cover`;
    c.classList.toggle("pinned", pins.has(i)); c.tabIndex = 0; c.setAttribute("role", "button"); c.setAttribute("aria-pressed", String(pins.has(i)));
    const toggle = () => {
      if (pins.has(i)) pins.delete(i); else { pins.add(i); if (!g.cover && groups.filter((x) => x.cover).length < 4) { g.cover = true; groupList(); render(); return; } }
      stock(plank, g); render();
    };
    c.addEventListener("click", toggle);
    c.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
    plank.append(c);
  }
  if (g.items.length > items.length) { const m = document.createElement("span"); m.className = "more"; m.textContent = `+${g.items.length - items.length}`; plank.append(m); }
}

// ---- painting --------------------------------------------------------------------------------------------------------
for (const [id, t] of Object.entries(THEMES)) $("[data-theme]").add(new Option(t.label, id));
for (const [id, f] of Object.entries(FONTS)) $("[data-font]").add(new Option(f.label, id));
$("[data-theme]").value = st.theme; $("[data-font]").value = st.font;
const T = () => THEMES[st.theme], F = (px, bold) => `${bold ? "700 " : ""}${px}px ${FONTS[st.font].css}`;

function fitText(x, text, maxW, size, bold) {
  let s = size;
  x.font = F(s, bold);
  while (s > 10 && x.measureText(text).width > maxW) x.font = F(--s, bold);
  if (x.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && x.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}
function sprite(x, r, p) {
  x.imageSmoothingEnabled = p.scale < 1; x.imageSmoothingQuality = "high";
  x.drawImage(r.src, r.box.x, r.box.y, r.box.w, r.box.h, p.x, p.y, p.w, p.h);
}
const used = () => groups.filter((g) => g.include && g.items.length);
const title = () => $("[data-title]").value.trim() || "My Asset Pack";
function totals() {
  const gs = used(), all = gs.flatMap((g) => g.items);
  return { total: all.length, grid: gridGuess(all.map((i) => ({ w: recs[i].box.cellW, h: recs[i].box.cellH }))) };
}
const sub = () => $("[data-sub]").value.trim() || subtitle({ ...totals(), kind: $("[data-kind]").value.trim() || "Game Asset Pack" });

const SIZE = () => COVER_SIZES[st.size];
function drawCover(c) {
  const { w: W, h: H } = SIZE(), u = Math.min(W / 630, H / 500), band = Math.round(120 * u);
  c.width = W; c.height = H;
  const x = c.getContext("2d"), t = T();
  x.fillStyle = t.bg; x.fillRect(0, 0, W, H);
  if (st.bg) {   // the backdrop fills the window, cropped to fit; small pixel art stays crisp
    const b = st.bg, k = Math.max(W / b.width, (H - band) / b.height);
    x.imageSmoothingEnabled = k < 1 || b.width > 320;
    x.drawImage(b, (W - b.width * k) / 2, (H - band - b.height * k) / 2, b.width * k, b.height * k);
  }
  // pinned sprites go on the cover instead of an even spread
  const rows = used().filter((g) => g.cover).slice(0, 4).map((g) => { const p = g.items.filter((i) => pins.has(i)); return p.length ? p : g.items; });
  const L = coverLayout(rows.map((items) => items.map((i) => ({ w: recs[i].box.w, h: recs[i].box.h }))), { band, w: W, h: H, pad: Math.round(12 * u), gap: Math.round(8 * u), minPerRow: W > H * 1.5 ? 7 : 5 });
  for (const p of L.places) sprite(x, recs[rows[p.row][p.i]], p);
  x.fillStyle = t.panel; x.fillRect(0, H - band, W, band);
  x.fillStyle = t.accent; x.fillRect(0, H - band, W, Math.max(2, Math.round(2 * u)));
  let left = Math.round(24 * u);
  if (st.logo) {
    const l = st.logo, lh = band - Math.round(28 * u), k = Math.min(lh / l.height, (W * 0.3) / l.width);
    x.imageSmoothingEnabled = !(k >= 1 && Number.isInteger(k)) && l.width > 128;
    x.drawImage(l, left, H - band + (band - l.height * k) / 2 + 1, l.width * k, l.height * k);
    left += Math.round(l.width * k + 18 * u);
  }
  x.textBaseline = "alphabetic"; x.fillStyle = t.ink;
  x.fillText(fitText(x, title(), W - left - 24 * u, Math.round(34 * u), true), left, H - band + Math.round(52 * u));
  x.fillStyle = t.accent; x.fillText(fitText(x, sub(), W - left - 24 * u, Math.round(18 * u), false), left, H - band + Math.round(92 * u));
  $("[data-cover-cap]").textContent = `Cover · ${W} × ${H} · click the sign above to change the words`;
}
/** One sheet: a title band, then the grid. */
function drawSheet(c, L, items, head, note) {
  const x = c.getContext("2d"), t = T();
  c.width = L.width; c.height = L.height;
  x.fillStyle = t.bg; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = t.panel; x.fillRect(0, 0, c.width, L.top - 24);
  x.fillStyle = t.accent; x.fillRect(0, L.top - 26, c.width, 2);
  x.fillStyle = t.ink; x.textBaseline = "middle";
  const hh = L.top - 26;
  x.fillText(fitText(x, head, c.width * 0.62, Math.min(34, hh * 0.42), true), 28, hh / 2);
  x.fillStyle = t.muted; const n = fitText(x, note, c.width * 0.34, 16, false);
  x.fillText(n, c.width - 28 - x.measureText(n).width, hh / 2);
  for (const p of L.places) {
    const r = recs[items[p.i]];
    if (st.panels) { x.fillStyle = t.panel; x.fillRect(p.cell.x, p.cell.y, p.cell.w, p.cell.h); }
    sprite(x, r, p);
    if (p.label) {
      x.fillStyle = t.muted; x.textBaseline = "top";
      x.fillText(fitText(x, r.name, p.label.w, 12, false), p.label.x, p.label.y);
      x.textBaseline = "middle";
    }
  }
}
let outputs = [];   // [{ name, canvas }]
function render() {
  if (!recs.length) return;
  if (st.font === "display" && !document.fonts.check(F(20, true))) { document.fonts.load(F(20, true)).then(render); }
  outputs = [];
  const cover = $("[data-cover]"); drawCover(cover); outputs.push({ name: `Cover_${SIZE().w}x${SIZE().h}`, canvas: cover });
  const anim = animated();
  $("[data-save-gif]").disabled = !anim.length;
  $("[data-gif-note]").textContent = anim.length ? `The GIF plays ${anim.length} animation sheet${anim.length === 1 ? "" : "s"}.` : "No animation sheets found, so there's no GIF: set a frame size on a shelf if a sheet wasn't spotted.";
  const gs = used(), pv = $("[data-previews]"), ct = $("[data-contact]"), slug = title().replace(/[^\w]+/g, "_").replace(/^_|_$/g, "");
  pv.textContent = ""; ct.textContent = "";
  gs.forEach((g, gi) => {
    const items = st.per ? spread(g.items, st.per) : g.items;
    const L = gridLayout(items.map((i) => recs[i].box), { width: st.width, labels: st.labels, maxH: st.per ? Infinity : st.width * 2 });
    const c = document.createElement("canvas");
    const shown = L.shown < g.items.length ? `${L.shown} of ${g.items.length}` : `${g.items.length}`;
    drawSheet(c, L, items, g.label || "Sprites", `${shown} ${g.items.length === 1 ? "sprite" : "sprites"}  ·  ${title()}`);
    const name = `Preview_${String(gi + 1).padStart(2, "0")}_${(g.label || "Sprites").replace(/[^\w]+/g, "_")}`;
    outputs.push({ name, canvas: c });
    const fig = document.createElement("figure"), cap = document.createElement("figcaption");
    cap.textContent = `${name}.png · ${c.width}×${c.height}`; fig.append(cap, c); pv.append(fig);
  });
  $("[data-prev-note]").textContent = `one per group · ${st.width} px wide`;
  const all = gs.flatMap((g) => g.items), pages = contactPages(all.map((i) => recs[i].box), { width: st.width, maxH: Math.round(st.width * 1.8) });
  pages.forEach((L, pi) => {
    const c = document.createElement("canvas"), items = all;
    drawSheet(c, L, items, `${title()}: everything`, pages.length > 1 ? `page ${pi + 1} of ${pages.length}` : `${all.length} sprites`);
    const name = `Contact_Sheet_${String(pi + 1).padStart(2, "0")}`;
    outputs.push({ name, canvas: c });
    const fig = document.createElement("figure"), cap = document.createElement("figcaption");
    cap.textContent = `${name}.png · ${c.width}×${c.height}`; fig.append(cap, c); ct.append(fig);
  });
  $("[data-contact-note]").textContent = `${all.length} sprites, labelled${pages.length > 1 ? `, ${pages.length} pages` : ""}`;
  const { grid } = totals();
  $("[data-listing]").value = listingText({ title: title(), grid,
    groups: gs.map((g) => ({ label: g.label || "Sprites", count: g.items.length, animated: g.items.filter((i) => recs[i].box.frames > 1).length,
      sizes: g.items.map((i) => `${recs[i].w}x${recs[i].h}`) })),
    files: all.length <= 400 ? all.map((i) => recs[i].path.split("/").slice(1).join("/") || recs[i].path) : null,
    sizes: variants?.sizes });
  outputs.slug = slug || "pack";
}
let timer = 0;
const later = () => { clearTimeout(timer); timer = setTimeout(render, 80); };
["[data-title]", "[data-kind]", "[data-sub]"].forEach((s) => $(s).addEventListener("input", later));
$("[data-theme]").addEventListener("change", (e) => { st.theme = e.target.value; render(); });
$("[data-font]").addEventListener("change", (e) => { st.font = e.target.value; render(); });
$("[data-width]").addEventListener("change", (e) => { st.width = Number(e.target.value); render(); });
$("[data-per]").addEventListener("change", (e) => { st.per = Number(e.target.value); render(); });
$("[data-labels]").addEventListener("change", (e) => { st.labels = e.target.checked; render(); });
$("[data-panels]").addEventListener("change", (e) => { st.panels = e.target.checked; render(); });

// ---- the animated preview --------------------------------------------------------------------------------------------
/** Animation sheets among the shown groups, at most 12. */
const animated = () => used().flatMap((g) => g.items).filter((i) => recs[i].box.frames > 1).slice(0, 12);
function gifFrames() {
  const list = animated(), t = T();
  const L = gifLayout(list.map((i) => ({ w: recs[i].box.cellW, h: recs[i].box.cellH })), { width: Math.min(960, Math.max(480, SIZE().w)) });
  // each sheet plays its first row (or its column, for a vertical strip); the GIF is long enough for the longest one, up to 24 frames
  const seq = list.map((i) => { const r = recs[i], cols = Math.floor(r.w / r.box.cellW), rws = Math.floor(r.h / r.box.cellH);
    return cols > 1 ? [...Array(cols).keys()].map((k) => [k * r.box.cellW, 0]) : [...Array(rws).keys()].map((k) => [0, k * r.box.cellH]); });
  const n = Math.min(24, Math.max(...seq.map((s) => s.length)));
  const cv = document.createElement("canvas"); cv.width = L.width; cv.height = L.height;
  const x = cv.getContext("2d"), frames = [];
  for (let f = 0; f < n; f++) {
    x.fillStyle = t.bg; x.fillRect(0, 0, cv.width, cv.height);
    L.places.forEach((p) => {
      const r = recs[list[p.i]], [sx, sy] = seq[p.i][f % seq[p.i].length];
      if (st.panels) { x.fillStyle = t.panel; x.fillRect(p.x, p.y, p.w, p.h); }
      x.imageSmoothingEnabled = false;
      x.drawImage(r.src, sx, sy, r.box.cellW, r.box.cellH, p.x, p.y, p.w, p.h);
    });
    frames.push(x.getImageData(0, 0, cv.width, cv.height));
  }
  return frames;
}
const hexToRgb = (hx) => { const v = parseInt(String(hx).replace("#", "").slice(0, 6), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; };
async function gifBytes() {
  const frames = gifFrames();
  if (!frames.length) return null;
  return encodeGif(frames, { delay: 12, background: hexToRgb(T().bg) }).bytes;
}
$("[data-save-gif]").addEventListener("click", async () => {
  const b = await gifBytes();
  if (b) save(new Blob([b], { type: "image/gif" }), `${outputs.slug}_Animated.gif`);
});

// ---- cover art: size, backdrop and logo ------------------------------------------------------------------------------
for (const [id, s] of Object.entries(COVER_SIZES)) $("[data-size]").add(new Option(s.label, id));
$("[data-size]").value = st.size;
$("[data-size]").addEventListener("change", (e) => { st.size = e.target.value; render(); });
for (const k of ["bg", "logo"]) {
  $(`[data-${k}]`).addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { st[k] = await createImageBitmap(f); $(`[data-${k}-clear]`).hidden = false; render(); }
    catch { info(`${f.name} couldn't be read as an image.`); }
  });
  $(`[data-${k}-clear]`).addEventListener("click", (e) => { st[k] = null; e.target.hidden = true; render(); });
}

// ---- export ----------------------------------------------------------------------------------------------------------
const pngBytes = async (c) => new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, "image/png"))).arrayBuffer());
function save(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$("[data-save-cover]").addEventListener("click", async () => save(new Blob([await pngBytes($("[data-cover]"))], { type: "image/png" }), `${outputs.slug}_Cover_${SIZE().w}x${SIZE().h}.png`));
$("[data-save-zip]").addEventListener("click", async () => {
  const files = [];
  for (const o of outputs) files.push({ name: `${o.name}.png`, bytes: await pngBytes(o.canvas) });
  const gif = await gifBytes();
  if (gif) files.push({ name: "Animated.gif", bytes: gif });
  files.push({ name: "Listing.txt", bytes: new TextEncoder().encode($("[data-listing]").value) });
  save(makeZip(files), `${outputs.slug}_store_page.zip`);
});
$("[data-copy]").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("[data-listing]").value); $("[data-copy]").textContent = "Copied"; }
  catch { $("[data-listing]").select(); }
  setTimeout(() => ($("[data-copy]").textContent = "Copy"), 1500);
});

// ---- the stockroom: every sheet, opened on request -------------------------------------------------------------------
$("[data-stock-open]").addEventListener("click", () => $("[data-stock]").showModal());
$("[data-stock-close]").addEventListener("click", () => $("[data-stock]").close());

// open straight into the demo pack, so the shop is never empty
loadDemo();
