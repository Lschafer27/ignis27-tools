// Pixel Grid Cleaner: the page. All image work is in core.js. MIT licence, Ignis27 Studios.
import { PRESETS, clean, hex } from "./core.js";
import { makeZip } from "../shared/zip.js";
import { demoImage } from "./demo.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const MAX_SIDE = 4096;

const opts = { ...PRESETS["ai-sprite"], step: 34, far: 120, cell: 8, ox: 0, oy: 0, outlineColour: [26, 20, 32] };
const files = [];   // { name, img, result }
let cur = -1, zoom = 6, zoomTouched = false, timer = 0;

// ---- settings ----------------------------------------------------------------------------------------------------
const presetSel = $("[data-preset]");
for (const [id, p] of Object.entries(PRESETS)) presetSel.add(new Option(p.label, id));
presetSel.add(new Option("Custom", "custom"));

function showOpts() {
  $$("[data-k]").forEach((el) => {
    const k = el.dataset.k;
    if (el.type === "checkbox") el.checked = !!opts[k]; else el.value = opts[k];
    const out = $(`[data-out="${k}"]`);
    if (out) out.textContent = opts[k];
  });
  $$('input[name="size"]').forEach((r) => (r.checked = r.value === opts.size));
  $("[data-width]").value = opts.width;
  $("[data-cell]").value = opts.cell;
  $("[data-ox]").value = opts.ox ?? 0;
  $("[data-oy]").value = opts.oy ?? 0;
  $("[data-k='far']").closest(".field").hidden = !opts.removeBg;
}

presetSel.addEventListener("change", () => {
  if (presetSel.value === "custom") return;
  Object.assign(opts, PRESETS[presetSel.value]);
  showOpts();
  schedule();
});
function changed() { presetSel.value = "custom"; schedule(); }
$$("[data-k]").forEach((el) => el.addEventListener("input", () => {
  const k = el.dataset.k;
  opts[k] = el.type === "checkbox" ? el.checked : Number(el.value);
  const out = $(`[data-out="${k}"]`);
  if (out) out.textContent = opts[k];
  if (k === "removeBg") $("[data-k='far']").closest(".field").hidden = !opts.removeBg;
  changed();
}));
$$('input[name="size"]').forEach((r) => r.addEventListener("change", () => { opts.size = r.value; changed(); }));
$("[data-width]").addEventListener("input", (e) => { opts.width = Math.max(4, Number(e.target.value) || 48); opts.size = "width"; showOpts(); changed(); });
$("[data-cell]").addEventListener("input", (e) => { opts.cell = Math.max(2, Number(e.target.value) || 8); opts.size = "cell"; showOpts(); changed(); });
for (const k of ["ox", "oy"]) $(`[data-${k}]`).addEventListener("input", (e) => { opts[k] = Math.max(0, Number(e.target.value) || 0); opts.size = "cell"; showOpts(); changed(); });
$("[data-outline-colour]").addEventListener("input", (e) => {
  const v = e.target.value;
  opts.outlineColour = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
  if (opts.outline) changed();
});
presetSel.value = "ai-sprite";
showOpts();

// ---- loading -----------------------------------------------------------------------------------------------------
async function readFile(file) {
  const bmp = await createImageBitmap(file);
  if (Math.max(bmp.width, bmp.height) > MAX_SIDE) { toast(`${file.name} is larger than ${MAX_SIDE} px, so it was skipped.`); return null; }
  const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext("2d");
  g.drawImage(bmp, 0, 0);
  const id = g.getImageData(0, 0, bmp.width, bmp.height);
  return { w: id.width, h: id.height, d: id.data };
}

async function addFiles(list) {
  if (files.length && files.every((f) => f.demo)) files.length = 0;   // your own images replace the demo
  const start = files.length;
  for (const f of list) {
    if (!f.type.startsWith("image/")) continue;
    try {
      const img = await readFile(f);
      if (img) files.push({ name: f.name.replace(/\.[^.]+$/, "") || "image", img, result: null });
    } catch { toast(`Couldn't read ${f.name}.`); }
  }
  if (files.length > start) select(start);
}

for (const inp of [$("[data-open]"), $("[data-open-2]")]) inp.addEventListener("change", (e) => { addFiles([...e.target.files]); e.target.value = ""; });
function loadDemo() { files.push({ name: "demo-potion", img: demoImage(), result: null, demo: true }); select(files.length - 1); }
$("[data-demo]").addEventListener("click", loadDemo);
$("[data-swap]").addEventListener("click", () => {
  document.body.classList.toggle("swapped");
  $("[data-ref-label]").textContent = document.body.classList.contains("swapped") ? "The result" : "The original";
  zoomTouched = false; fitSource(); if (files[cur]?.result) { drawResult(); drawGrid(); }
});
window.addEventListener("paste", (e) => { if (e.clipboardData?.files?.length) addFiles([...e.clipboardData.files]); });
window.addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("dragging"); });
window.addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("dragging"); });
window.addEventListener("drop", (e) => { e.preventDefault(); document.body.classList.remove("dragging"); addFiles([...e.dataTransfer.files]); });

function select(i) {
  cur = i;
  zoomTouched = false;
  $("[data-empty]").hidden = true;
  $("[data-views]").hidden = false;
  $("[data-export]").hidden = false;
  drawSource();
  strip();
  schedule(0);
}

// ---- processing + drawing ----------------------------------------------------------------------------------------
function schedule(delay = 120) {
  clearTimeout(timer);
  if (cur < 0) return;
  timer = setTimeout(run, delay);
}

function run() {
  const f = files[cur];
  if (!f) return;
  f.result = clean(f.img, opts);
  // a grid found automatically becomes the starting point for fixing it by hand
  const g = f.result.grid;
  if (opts.size === "auto" && g) { opts.cell = g.sx; opts.ox = Math.round((g.ox % g.sx) * 2) / 2; opts.oy = Math.round((g.oy % g.sy) * 2) / 2; showOpts(); }
  drawResult();
  drawGrid();
  info();
}

function toCanvas(img, scale = 1) {
  const c = document.createElement("canvas");
  c.width = img.w; c.height = img.h;
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(img.d), img.w, img.h), 0, 0);
  if (scale === 1) return c;
  const big = document.createElement("canvas");
  big.width = img.w * scale; big.height = img.h * scale;
  const g = big.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(c, 0, 0, big.width, big.height);
  return big;
}

function drawSource() {
  const f = files[cur], c = $("[data-src]");
  c.width = f.img.w; c.height = f.img.h;
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(f.img.d), f.img.w, f.img.h), 0, 0);
  fitSource();
}

/** Shows the original as large as its pane allows (pixelated, so AI blur stays visible). */
function fitSource() {
  const f = files[cur], c = $("[data-src]"), wrap = c.parentElement;
  if (!f) return;
  const k = Math.min((wrap.clientWidth - 24) / f.img.w, (wrap.clientHeight - 24) / f.img.h);
  c.style.width = Math.max(1, Math.floor(f.img.w * k)) + "px";
  c.style.height = Math.max(1, Math.floor(f.img.h * k)) + "px";
}

function drawGrid() {
  const f = files[cur], src = $("[data-src]"), ov = $("[data-grid]");
  const g = f?.result?.grid;
  const W = src.clientWidth, H = src.clientHeight, k = W / f.img.w;
  const dense = g && g.sx * k < 4;   // lines closer than 4 screen px read as a wash, not a grid
  const label = $("[data-show-grid]").parentElement;
  label.title = dense ? "The grid is too fine to draw at this size" : "";
  label.classList.toggle("muted", !!dense);
  const show = $("[data-show-grid]").checked && g && !dense;
  ov.hidden = !show;
  if (!show) return;
  ov.width = W; ov.height = H;
  ov.style.left = src.offsetLeft + "px"; ov.style.top = src.offsetTop + "px";
  ov.style.width = W + "px"; ov.style.height = H + "px";
  const ctx = ov.getContext("2d");
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--grid-line").trim() || "rgba(111, 211, 255, 0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = g.ox % g.sx; x <= f.img.w; x += g.sx) { const p = Math.round(x * k) + 0.5; ctx.moveTo(p, 0); ctx.lineTo(p, H); }
  for (let y = g.oy % g.sy; y <= f.img.h; y += g.sy) { const p = Math.round(y * k) + 0.5; ctx.moveTo(0, p); ctx.lineTo(W, p); }
  ctx.stroke();
}
$("[data-show-grid]").addEventListener("change", drawGrid);
window.addEventListener("resize", () => { fitSource(); drawGrid(); if (files[cur]?.result && !zoomTouched) drawResult(); });

function drawResult() {
  const r = files[cur].result.out, wrap = $(".result-wrap");
  if (!zoomTouched) {
    zoom = Math.max(1, Math.min(16, Math.floor(Math.min((wrap.clientWidth - 24) / r.w, (wrap.clientHeight - 24) / r.h))));
    $("[data-zoom]").value = zoom;
    $("[data-zoom-out]").textContent = zoom + "×";
  }
  const big = toCanvas(r, zoom), c = $("[data-out-canvas]");
  c.width = big.width; c.height = big.height;
  c.getContext("2d").drawImage(big, 0, 0);
}
$("[data-zoom]").addEventListener("input", (e) => {
  zoom = Number(e.target.value); zoomTouched = true;
  $("[data-zoom-out]").textContent = zoom + "×";
  if (files[cur]?.result) drawResult();
});

function info() {
  const r = files[cur].result;
  $("[data-info]").hidden = false;
  $("[data-notes]").textContent = r.notes.join(" ");
  $("[data-dims]").textContent = `${r.out.w} × ${r.out.h} px`;
  $("[data-ncol]").textContent = `${r.palette.length} colour${r.palette.length === 1 ? "" : "s"}`;
  const sw = $("[data-swatches]");
  sw.replaceChildren(...r.palette.map((c) => {
    const b = document.createElement("button");
    b.style.background = hex(c); b.title = hex(c); b.setAttribute("aria-label", "Copy " + hex(c));
    b.addEventListener("click", () => navigator.clipboard?.writeText(hex(c)).then(() => toast(`Copied ${hex(c)}`)));
    return b;
  }));
}

function strip() {
  const s = $("[data-strip]");
  $("[data-save-all]").hidden = files.length < 2;
  s.replaceChildren(...files.map((f, i) => {
    const b = document.createElement("button");
    b.title = f.name;
    if (i === cur) b.setAttribute("aria-current", "true");
    const im = document.createElement("img");
    im.alt = f.name;
    im.src = toCanvas(f.img).toDataURL();
    b.append(im);
    b.addEventListener("click", () => select(i));
    return b;
  }));
}

// ---- export ------------------------------------------------------------------------------------------------------
const scale = () => Number($("[data-scale]").value);
const pngBytes = (img, k) => new Promise((ok) => toCanvas(img, k).toBlob(async (b) => ok(new Uint8Array(await b.arrayBuffer())), "image/png"));
const fileName = (f, k) => `${f.name}-clean${k > 1 ? "@" + k + "x" : ""}.png`;

function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

$("[data-save]").addEventListener("click", async () => {
  const f = files[cur];
  if (!f?.result) return;
  download(new Blob([await pngBytes(f.result.out, scale())], { type: "image/png" }), fileName(f, scale()));
});

$$("[data-save-pal]").forEach((b) => b.addEventListener("click", () => {
  const f = files[cur];
  if (!f?.result) return;
  const pal = f.result.palette;
  const text = b.dataset.savePal === "gpl"
    ? `GIMP Palette\nName: ${f.name}\nColumns: 8\n#\n` + pal.map((c) => `${c.map((v) => String(v).padStart(3)).join(" ")}\t${hex(c)}`).join("\n") + "\n"
    : pal.map((c) => hex(c).slice(1)).join("\n") + "\n";
  download(new Blob([text], { type: "text/plain" }), `${f.name}.${b.dataset.savePal}`);
}));

$("[data-save-all]").addEventListener("click", async (e) => {
  const btn = e.currentTarget, k = scale(), out = [];
  btn.disabled = true;
  for (let i = 0; i < files.length; i++) {
    btn.textContent = `Cleaning ${i + 1} of ${files.length}…`;
    await new Promise((r) => setTimeout(r, 0));
    const f = files[i];
    f.result = clean(f.img, opts);
    out.push({ name: fileName(f, k), bytes: await pngBytes(f.result.out, k) });
  }
  download(makeZip(out), "cleaned-sprites.zip");
  btn.textContent = "Download all as ZIP";
  btn.disabled = false;
});

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg; t.setAttribute("role", "status");
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

// Open on the demo, so the mat never starts empty. Your own images replace it.
loadDemo();
