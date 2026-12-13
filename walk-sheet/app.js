// Walk Sheet Studio: the page. All sheet work is in core.js. MIT licence, Ignis27 Studios.
import { DIRS, LAYOUTS, grid, frameRect, usedCols, guessFrame, guessRows, toCheck, oneSided, ASYM_WARN, makePlan, buildSheet, sheetJson, importNotes } from "./core.js";
import { demoSheet } from "./demo.js";
import { makeZip } from "../shared/zip.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const MAX_SIDE = 4096;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const st = {
  img: null, name: "walk-sheet",
  g: { fw: 24, fh: 32, ox: 0, oy: 0, gx: 0, gy: 0 },
  assign: {},                 // direction -> source row
  layout: "rpg",
  o: { outW: 24, outH: 32, frames: 3, pad: 0 },
  fps: 6, zoom: 5, playing: !reduceMotion, tick: 0,
};
let gr = null, built = null, plan = null, notes = [];

// ---- loading -----------------------------------------------------------------------------------------------------
function toData(source, w, h) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.drawImage(source, 0, 0);
  return x.getImageData(0, 0, w, h);
}
async function openFile(file) {
  if (!file || !file.type.startsWith("image/")) return;
  const bmp = await createImageBitmap(file);
  if (bmp.width > MAX_SIDE || bmp.height > MAX_SIDE) { alert(`That image is ${bmp.width}×${bmp.height}. Walk Sheet Studio takes sheets up to ${MAX_SIDE} px a side.`); return; }
  load(toData(bmp, bmp.width, bmp.height), file.name.replace(/\.[^.]+$/, ""), null);
}
function load(img, name, preset) {
  st.img = img; st.name = name.replace(/[^\w.-]+/g, "-") || "walk-sheet";
  const g = preset ? { fw: preset.fw, fh: preset.fh, why: "demo sheet" } : guessFrame(img);
  Object.assign(st.g, { fw: g.fw, fh: g.fh, ox: 0, oy: 0, gx: 0, gy: 0 });
  $("[data-why]").textContent = g.why;
  regrid(true);
  if (preset?.assign) { st.assign = { ...preset.assign }; setRowsState("set"); } else st.assign = rowsGuess();
  $("[data-name]").value = st.name;
  $("[data-empty]").hidden = true; $("[data-work]").hidden = false;
  $$("[data-need]").forEach((e) => (e.hidden = false));
  const info = $("[data-sheet-info]"); info.hidden = false; info.textContent = `${name} · ${img.width}×${img.height}`;
  showGrid(); rows(); update();
}
/** Rows from the sheet itself (side views are lopsided, the front shows a face); else the chosen layout's order. */
function rowsGuess() {
  const g = guessRows(st.img, gr), why = $("[data-why]");
  why.textContent = why.textContent.replace(/\. (Rows|Check).*$/, "");
  if (g) {
    const check = toCheck(g);
    why.textContent += `. Rows: ${g.why}.`;
    setRowsState(check ? "check" : "guessed", g.why, check);
    return g.assign;
  }
  why.textContent += ". Check which way each row faces below.";
  setRowsState("unsure");
  return defaultAssign();
}
/** How sure the row directions are: "guessed" (read from the sheet), "check" (read, but one pair could be swapped),
 *  "unsure" (the layout's usual order) or "set" (by you). */
function setRowsState(state, why = "", check = "") {
  st.rowsState = state; st.rowsCheck = check;
  const p = $("[data-rows-why]");
  p.className = "hint rows-why" + (state === "unsure" || state === "check" ? " warn" : "");
  p.textContent = state === "guessed" ? `Read from the sheet: ${why}. Watch the walkers above to be sure.`
    : state === "check" ? `Read from the sheet: ${why}. It couldn't tell ${check} apart, so watch those walkers: if they're swapped, one Swap button fixes it.`
    : state === "unsure" ? "The tool couldn't tell which way these rows face, so they follow the usual order for the layout. Watch the walkers above and set each row."
    : "";
  p.hidden = state === "set";
}
/** Swap two directions' rows (one click when the guess got a pair backwards). */
function swapDirs(a, b) {
  const ra = st.assign[a], rb = st.assign[b];
  delete st.assign[a]; delete st.assign[b];
  if (rb != null) st.assign[a] = rb;
  if (ra != null) st.assign[b] = ra;
  setRowsState("set"); rows(); update();
}
$("[data-swap-lr]").addEventListener("click", () => swapDirs("left", "right"));
$("[data-swap-du]").addEventListener("click", () => swapDirs("down", "up"));
function defaultAssign() {
  // the chosen layout's order, as far as the sheet has rows
  const a = {};
  LAYOUTS[st.layout].order.forEach((d, i) => { if (i < gr.rows) a[d] = i; });
  return a;
}
function regrid(resetOut) {
  gr = grid(st.img, st.g);
  if (resetOut) {
    st.o.outW = gr.fw; st.o.outH = gr.fh;
    let n = 0; for (let r = 0; r < gr.rows; r++) n = Math.max(n, usedCols(st.img, gr, r));
    st.o.frames = Math.max(1, n || gr.cols);
  }
  for (const d of DIRS) if (st.assign[d] >= gr.rows) delete st.assign[d];
}

// ---- controls ----------------------------------------------------------------------------------------------------
for (const [id, l] of Object.entries(LAYOUTS)) $("[data-layout]").add(new Option(l.label, id));
$("[data-layout]").addEventListener("change", (e) => { st.layout = e.target.value; update(); });

function showGrid() {
  $$("[data-g]").forEach((el) => (el.value = st.g[el.dataset.g]));
  $$("[data-o]").forEach((el) => (el.value = st.o[el.dataset.o]));
}
$$("[data-g]").forEach((el) => el.addEventListener("input", () => {
  const v = Math.max(el.dataset.g.startsWith("f") ? 1 : 0, Number(el.value) || 0);
  st.g[el.dataset.g] = v;
  const sizeChanged = el.dataset.g === "fw" || el.dataset.g === "fh";
  regrid(sizeChanged); if (sizeChanged) $$("[data-o]").forEach((o) => (o.value = st.o[o.dataset.o]));
  rows(); update();
}));
$$("[data-o]").forEach((el) => el.addEventListener("input", () => {
  const k = el.dataset.o, v = Number(el.value) || 0;
  st.o[k] = k === "outW" ? Math.max(gr.fw, v) : k === "outH" ? Math.max(gr.fh, v) : k === "frames" ? Math.max(1, v) : Math.max(0, v);
  update();
}));
$$("[data-o='outW'], [data-o='outH']").forEach((el) => el.addEventListener("change", () => (el.value = st.o[el.dataset.o])));
$("[data-guess]").addEventListener("click", () => {
  const g = guessFrame(st.img);
  Object.assign(st.g, { fw: g.fw, fh: g.fh, ox: 0, oy: 0, gx: 0, gy: 0 });
  $("[data-why]").textContent = g.why;
  regrid(true); st.assign = rowsGuess(); showGrid(); rows(); update();
});

/** One line per source row: a small animated preview and the direction it faces. */
function rows() {
  const ol = $("[data-rows]"); ol.textContent = "";
  for (let r = 0; r < gr.rows; r++) {
    const li = document.createElement("li");
    const cv = document.createElement("canvas"); cv.className = "pixelated row-thumb"; cv.dataset.row = r;
    const sel = document.createElement("select"); sel.setAttribute("aria-label", `Row ${r + 1} faces`);
    sel.add(new Option("not used", ""));
    for (const d of DIRS) sel.add(new Option(d, d));
    sel.value = DIRS.find((d) => st.assign[d] === r) || "";
    sel.addEventListener("change", () => {
      for (const d of DIRS) if (st.assign[d] === r) delete st.assign[d];
      if (sel.value) st.assign[sel.value] = r;
      setRowsState("set"); rows(); update();
    });
    const lab = document.createElement("span"); lab.className = "small muted"; lab.textContent = `Row ${r + 1}`;
    li.append(cv, lab, sel); ol.append(li);
  }
}

// ---- drawing -----------------------------------------------------------------------------------------------------
function put(canvas, img, scale) {
  canvas.width = img.width; canvas.height = img.height;
  canvas.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
  canvas.style.width = img.width * scale + "px"; canvas.style.height = img.height * scale + "px";
}
function fitScale(w, h, maxW, maxH) { return Math.max(1, Math.min(8, Math.floor(Math.min(maxW / w, maxH / h)))); }

function update() {
  if (!st.img) return;
  const order = LAYOUTS[st.layout].order;
  ({ plan, notes } = makePlan(order, st.assign));
  built = buildSheet(st.img, gr, plan, st.o);
  // source sheet with the frame grid drawn over it
  const src = $("[data-src]"), sc = fitScale(st.img.width, st.img.height, 520, 420);
  put(src, st.img, 1);
  src.width = st.img.width * sc; src.height = st.img.height * sc; src.style.width = src.width + "px"; src.style.height = src.height + "px";
  const x = src.getContext("2d"); x.imageSmoothingEnabled = false;
  const tmp = document.createElement("canvas"); put(tmp, st.img, 1); x.drawImage(tmp, 0, 0, src.width, src.height);
  const css = getComputedStyle(document.documentElement), v = (n, d) => css.getPropertyValue(n).trim() || d;
  x.strokeStyle = v("--grid-line", "rgba(111,211,255,.55)"); x.lineWidth = 1; x.font = "11px ui-monospace, monospace"; x.fillStyle = v("--accent", "#ff9a4a");
  for (let r = 0; r < gr.rows; r++) for (let c = 0; c < gr.cols; c++) {
    const f = frameRect(gr, r, c);
    x.strokeRect(f.x * sc + 0.5, f.y * sc + 0.5, f.w * sc - 1, f.h * sc - 1);
    if (c === 0) x.fillText(String(r + 1), f.x * sc + 3, f.y * sc + 12);
  }
  $("[data-src-dims]").textContent = `${gr.cols} × ${gr.rows} frames of ${gr.fw}×${gr.fh}`;
  put($("[data-out]"), built.sheet, fitScale(built.sheet.width, built.sheet.height, 520, 420));
  $("[data-out-dims]").textContent = `${built.sheet.width}×${built.sheet.height} · ${built.frames} × ${built.rows} frames of ${built.frameW}×${built.frameH}`;
  walkers();
  // notes: what was mirrored, and mirrored rows with one-sided details
  const ul = $("[data-notes]"); ul.textContent = "";
  const add = (t, cls) => { const li = document.createElement("li"); li.textContent = t; if (cls) li.className = cls; ul.append(li); };
  if (st.rowsState === "unsure") add("Rows not checked yet: the tool couldn't tell which way they face. Set each row under Rows before saving.", "warn");
  else if (st.rowsState === "check") add(`Rows read from the sheet, but check ${st.rowsCheck}: they could be swapped (Rows has a swap button).`, "warn");
  else if (st.rowsState === "guessed") add("Rows read from the sheet. A quick look at the walkers, then you're set.");
  const front = st.assign.down != null || st.assign.up != null, a = oneSided(st.img, gr, st.assign);
  for (const p of plan) {
    if (!p.mirrored) continue;
    add(`${p.dir}: mirrored from row ${p.src + 1}.` + (!front
      ? " Mirroring swaps sides: anything worn or held on one side (bag strap, sword hand, side parting) ends up on the other."
      : a > ASYM_WARN
        ? ` Check it: the front / back view is ${Math.round(a * 100)}% one-sided (a strap, weapon hand, eye patch, side parting...), so the mirrored row shows that detail on the wrong side. Fix those pixels by hand, or draw this row.`
        : " The front and back views are symmetric, so the mirror should match them."), front && a <= ASYM_WARN ? "ok" : "warn");
  }
  for (const n of notes) if (/no \w+ row/.test(n)) add(n.replace("no ", "No ").replace(": left empty", ": its frames are left empty."), "warn");
  const used = new Set(plan.map((p) => p.src));
  for (let r = 0; r < gr.rows; r++) if (!used.has(r)) add(`Row ${r + 1} is not used in the output.`);
}

/** The four directions walking side by side, in the output's order. */
function walkers() {
  const box = $("[data-walkers]"); box.textContent = "";
  for (const p of plan) {
    const fig = document.createElement("figure"); fig.className = "walker";
    const cv = document.createElement("canvas"); cv.className = "pixelated"; cv.dataset.dir = p.dir;
    cv.width = built.frameW; cv.height = built.frameH;
    cv.style.width = built.frameW * st.zoom + "px"; cv.style.height = built.frameH * st.zoom + "px";
    const cap = document.createElement("figcaption");
    cap.innerHTML = `<b></b>${p.mirrored ? ' <span class="tag">mirrored</span>' : ""}${p.src < 0 ? ' <span class="tag bad">missing</span>' : ""}`;
    cap.querySelector("b").textContent = p.dir;
    const wrap = document.createElement("div"); wrap.className = "canvas-wrap checker"; wrap.append(cv);
    fig.append(wrap, cap); box.append(fig);
  }
  draw();
}

function draw() {
  if (!built) return;
  const n = built.frames, f = st.tick % n;
  const cell = built.frameW + built.pad * 2, cellH = built.frameH + built.pad * 2;
  const tmp = document.createElement("canvas"); tmp.width = built.sheet.width; tmp.height = built.sheet.height;
  tmp.getContext("2d").putImageData(new ImageData(built.sheet.data, built.sheet.width, built.sheet.height), 0, 0);
  $$("[data-walkers] canvas").forEach((cv, r) => {
    const x = cv.getContext("2d"); x.clearRect(0, 0, cv.width, cv.height);
    x.drawImage(tmp, f * cell + built.pad, r * cellH + built.pad, built.frameW, built.frameH, 0, 0, built.frameW, built.frameH);
  });
  // row thumbnails in the side panel walk too
  $$(".row-thumb").forEach((cv) => {
    const r = Number(cv.dataset.row), cols = Math.max(1, usedColsCache(r)), c = st.tick % cols;
    cv.width = gr.fw; cv.height = gr.fh; cv.style.width = gr.fw * 2 + "px"; cv.style.height = gr.fh * 2 + "px";
    const rect = frameRect(gr, r, c);
    cv.getContext("2d").drawImage(srcCanvas(), rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
  });
}
let _src = null, _srcImg = null, _cols = {};
function srcCanvas() {
  if (_srcImg !== st.img) { _src = document.createElement("canvas"); put(_src, st.img, 1); _srcImg = st.img; _cols = {}; }
  return _src;
}
function usedColsCache(r) {
  const k = `${r}:${gr.fw}:${gr.fh}:${gr.ox}:${gr.oy}:${gr.gx}:${gr.gy}`;
  return (_cols[k] ??= usedCols(st.img, gr, r));
}

let last = 0;
function loop(t) {
  if (st.playing && built && t - last >= 1000 / st.fps) { last = t; st.tick++; draw(); }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
const playBtn = $("[data-play]");
function showPlay() { playBtn.textContent = st.playing ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(st.playing)); }
playBtn.addEventListener("click", () => { st.playing = !st.playing; showPlay(); });
showPlay();
$("[data-fps]").addEventListener("input", (e) => { st.fps = Number(e.target.value); $("[data-fps-out]").textContent = st.fps; });
$("[data-zoom]").addEventListener("input", (e) => { st.zoom = Number(e.target.value); $("[data-zoom-out]").textContent = st.zoom + "x"; walkers(); });

// ---- export ------------------------------------------------------------------------------------------------------
function scaled(img, s) {
  const c = document.createElement("canvas"); c.width = img.width * s; c.height = img.height * s;
  const x = c.getContext("2d"); x.imageSmoothingEnabled = false;
  const t = document.createElement("canvas"); put(t, img, 1); x.drawImage(t, 0, 0, c.width, c.height);
  return c;
}
const pngBlob = (canvas) => new Promise((ok) => canvas.toBlob(ok, "image/png"));
function save(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const outName = () => ($("[data-name]").value.trim().replace(/[^\w.-]+/g, "-") || "walk-sheet");
$("[data-save-png]").addEventListener("click", async () => {
  const s = Number($("[data-scale]").value);
  save(await pngBlob(scaled(built.sheet, s)), `${outName()}${s > 1 ? "@" + s + "x" : ""}.png`);
});
$("[data-save-zip]").addEventListener("click", async () => {
  const name = outName(), order = LAYOUTS[st.layout].order;
  const png = new Uint8Array(await (await pngBlob(scaled(built.sheet, 1))).arrayBuffer());
  const enc = new TextEncoder();
  const zip = makeZip([
    { name: `${name}.png`, bytes: png },
    { name: `${name}.json`, bytes: enc.encode(JSON.stringify(sheetJson(built, name), null, 2)) },
    { name: `${name}-import-notes.txt`, bytes: enc.encode(importNotes(built, name, order)) },
  ]);
  save(zip, `${name}.zip`);
});

// ---- drop / paste / demo -----------------------------------------------------------------------------------------
for (const inp of document.querySelectorAll("[data-open], [data-open-2]")) inp.addEventListener("change", (e) => { openFile(e.target.files[0]); e.target.value = ""; });
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("dragging"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("dragging"); });
addEventListener("drop", (e) => { e.preventDefault(); document.body.classList.remove("dragging"); openFile(e.dataTransfer.files[0]); });
addEventListener("paste", (e) => { const f = [...e.clipboardData.files][0]; if (f) openFile(f); });
function loadDemo() { const d = demoSheet(); load(new ImageData(d.img.data, d.img.width, d.img.height), d.name, d); }
for (const b of document.querySelectorAll("[data-demo]")) b.addEventListener("click", loadDemo);

// ---- the command menu: one window at a time, like a battle menu ---------------------------------------------------
for (const b of $$("[data-tab]")) b.addEventListener("click", () => {
  for (const t of $$("[data-tab]")) t.setAttribute("aria-pressed", String(t === b));
  for (const p of $$("[data-pane]")) p.hidden = p.dataset.pane !== b.dataset.tab;
});

// open straight into the demo walker, so there is always someone on stage
loadDemo();
