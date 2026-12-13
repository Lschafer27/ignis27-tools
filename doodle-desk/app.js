// Doodle Desk: the page. MIT licence.
import { PANS, TOOLS, PAPERS, RULINGS, recognise, shapePoints, floodFill, hexToRgb, rgbToHex, widthAt, clampRect, unionRect, newLog, commit, undo, redo, timelapseFrames } from "./core.js";
import { W, H, WET, Stamper, paint, layDown, seeded, makeCanvas, flatten, Replay } from "./brushes.js";
import { encodeGif } from "../planet-forge/core.js";

const $ = (s, el = document) => el.querySelector(s);
const page = $("[data-page]"), wet = $("[data-wet]"), paperCanvas = $("[data-paper]");
wet.width = paperCanvas.width = W; wet.height = paperCanvas.height = H;
const wetCtx = wet.getContext("2d");

const state = {
  tool: "pencil", colour: PANS[0][1], sizes: {}, opacity: {}, sym: false, quick: true, steady: true,
  paper: "cream", ruling: "plain", layers: [], current: "sketch",
};
for (const [id, t] of Object.entries(TOOLS)) { state.sizes[id] = t.size; state.opacity[id] = t.opacity; }
let history = newLog(), timeline = [], dirtyTimer = 0;

// ---- layers ----

function addLayer(id, name, at = state.layers.length) {
  const canvas = makeCanvas();
  const l = { id, name, visible: true, opacity: 1, canvas, ctx: canvas.getContext("2d", { willReadFrequently: true }) };
  state.layers.splice(at, 0, l);
  return l;
}
const layer = (id = state.current) => state.layers.find((l) => l.id === id);

function renderStack() {
  const stack = $("[data-stack]");
  stack.replaceChildren(...state.layers.map((l) => { l.canvas.style.opacity = l.visible ? l.opacity : 0; return l.canvas; }));
  // The wet sheet shows above the layer it belongs to only roughly; it's above everything while you draw.
  renderSheets();
}

function renderSheets() {
  const list = $("[data-sheets]");
  list.replaceChildren(...[...state.layers].reverse().map((l) => {
    const li = document.createElement("li");
    li.className = "sheet" + (l.id === state.current ? " on" : "");
    li.innerHTML = `<button class="eye" title="Show or hide" aria-pressed="${l.visible}">${l.visible ? "◉" : "○"}</button>
      <input class="name" value="" aria-label="Layer name" maxlength="24">
      <span class="acts"><button data-up title="Move up">↑</button><button data-down title="Move down">↓</button><button data-del title="Throw this sheet away">✕</button></span>
      <input type="range" min="0" max="100" value="${Math.round(l.opacity * 100)}" aria-label="${l.name} opacity">`;
    $(".name", li).value = l.name;
    li.addEventListener("pointerdown", (e) => { if (!e.target.closest("button, input")) { state.current = l.id; renderSheets(); status(`Drawing on “${l.name}”.`); } });
    $(".name", li).addEventListener("focus", () => { state.current = l.id; });
    $(".name", li).addEventListener("change", (e) => { l.name = e.target.value.trim() || l.name; save(); });
    $(".eye", li).addEventListener("click", () => { l.visible = !l.visible; renderStack(); save(); });
    $("[type=range]", li).addEventListener("input", (e) => { l.opacity = e.target.value / 100; l.canvas.style.opacity = l.visible ? l.opacity : 0; save(); });
    const move = (d) => {
      const i = state.layers.indexOf(l), j = i + d;
      if (j < 0 || j >= state.layers.length) return;
      state.layers.splice(i, 1); state.layers.splice(j, 0, l); renderStack(); save();
    };
    $("[data-up]", li).addEventListener("click", () => move(1));
    $("[data-down]", li).addEventListener("click", () => move(-1));
    $("[data-del]", li).addEventListener("click", () => {
      if (state.layers.length === 1) return status("A page needs at least one sheet.");
      if (!confirm(`Throw away “${l.name}”? This can't be undone.`)) return;
      timeline.push({ tool: "delete-layer", layer: l.id });
      state.layers.splice(state.layers.indexOf(l), 1);
      if (state.current === l.id) state.current = state.layers.at(-1).id;
      renderStack(); save();
    });
    return li;
  }));
}

$("[data-add-layer]").addEventListener("click", () => {
  if (state.layers.length >= 8) return status("Eight sheets is the most a page can hold.");
  const id = "l" + Date.now().toString(36);
  addLayer(id, `Sheet ${state.layers.length + 1}`, state.layers.indexOf(layer()) + 1);
  state.current = id;
  renderStack(); save();
});

// ---- paper ----

function drawPaper() {
  const g = paperCanvas.getContext("2d"), p = PAPERS[state.paper];
  g.fillStyle = p.colour; g.fillRect(0, 0, W, H);
  g.fillStyle = g.strokeStyle = p.ink; g.lineWidth = 1.5;
  if (state.ruling === "dots") for (let y = 40; y < H; y += 40) for (let x = 40; x < W; x += 40) { g.beginPath(); g.arc(x, y, 2.2, 0, 6.29); g.fill(); }
  if (state.ruling === "grid") { g.beginPath(); for (let x = 40; x < W; x += 40) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = 40; y < H; y += 40) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); }
  if (state.ruling === "lines") { g.beginPath(); for (let y = 90; y < H; y += 48) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); }
  page.style.setProperty("--canvas-bg", p.colour);
  wet.style.mixBlendMode = state.tool === "marker" && state.paper !== "night" ? "multiply" : "normal";
}
const papers = $("[data-papers]");
for (const [id, p] of Object.entries(PAPERS)) {
  const b = document.createElement("button");
  b.className = "paper-pick"; b.style.background = p.colour; b.title = p.label; b.setAttribute("role", "radio"); b.dataset.paper = id;
  b.addEventListener("click", () => { state.paper = id; syncPaper(); drawPaper(); save(); });
  papers.append(b);
}
const ruling = $("[data-ruling]");
for (const [id, label] of Object.entries(RULINGS)) ruling.append(new Option(label, id));
ruling.addEventListener("change", () => { state.ruling = ruling.value; drawPaper(); save(); });
function syncPaper() { papers.querySelectorAll(".paper-pick").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.paper === state.paper))); ruling.value = state.ruling; }

// ---- tools (the cup) ----

const TOOL_ART = {
  pencil: (c) => `<path d="M6 30h8v150H6z" fill="#f2c14e"/><path d="M6 30h3v150H6z" fill="#e0a82e"/><path d="M6 30l4-22 4 22z" fill="#f0d9b5"/><path d="M8.6 15l1.4-7 1.4 7z" fill="#3a3a3a"/><rect x="6" y="180" width="8" height="10" fill="#c7c7c7"/><rect x="6" y="190" width="8" height="8" rx="2" fill="#f19aa8"/>`,
  ink: (c) => `<rect x="5.5" y="34" width="9" height="160" rx="3" fill="#24222a"/><rect x="5.5" y="60" width="9" height="4" fill="#c9a24b"/><path d="M6.5 34l3.5-26 3.5 26z" fill="#c9ccd0"/><path d="M9.4 18l.6-10 .6 10z" fill="#24222a"/>`,
  marker: (c) => `<rect x="3" y="40" width="14" height="150" rx="5" fill="#f4f1ea" stroke="#bdb6a8"/><rect x="3" y="150" width="14" height="40" rx="5" fill="${c}"/><path d="M5 40l2-14h6l2 14z" fill="#d8d2c6"/><path d="M7.5 26l1-12h3l1 12z" fill="${c}"/>`,
  water: (c) => `<rect x="7" y="58" width="6" height="140" rx="3" fill="#b5703c"/><rect x="6" y="40" width="8" height="20" rx="1" fill="#c9ccd0"/><path d="M6 40c0-12 2-24 4-32 2 8 4 20 4 32z" fill="${c}"/>`,
  eraser: (c) => `<rect x="4" y="44" width="12" height="150" rx="3" fill="#5fa8d3"/><rect x="4" y="20" width="12" height="26" rx="3" fill="#f6b8c0"/><rect x="4" y="44" width="12" height="6" fill="#e4e8eb"/>`,
  fill: (c) => `<rect x="7" y="70" width="6" height="128" rx="2" fill="#e8e2d6"/><path d="M5 70h10l-1-26H6z" fill="#c9ccd0"/><path d="M6 44h8l-2-20h-4z" fill="${c}" opacity=".9"/><ellipse cx="10" cy="22" rx="2.2" ry="3" fill="${c}"/>`,
};
const cup = $("[data-tools]");
function renderTools() {
  cup.replaceChildren(...Object.entries(TOOLS).map(([id, t]) => {
    const b = document.createElement("button");
    b.className = "tool"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(id === state.tool));
    b.title = `${t.label} (${t.key.toUpperCase()}): ${t.hint}`; b.setAttribute("aria-label", t.label);
    b.innerHTML = `<svg viewBox="0 0 20 200">${TOOL_ART[id](state.colour)}</svg>`;
    b.addEventListener("click", () => pickTool(id));
    return b;
  }));
  let name = $(".tool-name");
  if (!name) { name = document.createElement("span"); name.className = "tool-name"; cup.after(name); }
  name.textContent = TOOLS[state.tool].label;
}
function pickTool(id) {
  state.tool = id;
  const size = $("[data-size]"), op = $("[data-opacity]");
  size.disabled = id === "fill"; op.disabled = id === "eraser" || id === "fill";
  size.value = state.sizes[id] || 1; op.value = Math.round(state.opacity[id] * 100);
  showRulers(); renderTools(); drawPaper();
  status(TOOLS[id].hint);
}

// ---- colour (the tin) and rulers ----

const pans = $("[data-pans]"), colourInput = $("[data-colour]");
for (const [name, hex] of PANS) {
  const b = document.createElement("button");
  b.className = "pan"; b.style.background = hex; b.title = name; b.setAttribute("role", "radio"); b.setAttribute("aria-label", name); b.dataset.hex = hex;
  b.addEventListener("click", () => pickColour(hex));
  pans.append(b);
}
colourInput.addEventListener("input", () => pickColour(colourInput.value));
function pickColour(hex) {
  state.colour = hex.toLowerCase();
  colourInput.value = state.colour;
  pans.querySelectorAll(".pan").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.hex === state.colour)));
  const named = PANS.find(([, h]) => h === state.colour);
  $("[data-holding]").textContent = named ? `Holding: ${named[0]}` : `Holding: ${state.colour}`;
  renderTools();
}
const sizeIn = $("[data-size]"), opIn = $("[data-opacity]");
function showRulers() { $("[data-size-out]").textContent = state.tool === "fill" ? "" : `${state.sizes[state.tool]} px`; $("[data-opacity-out]").textContent = `${Math.round(state.opacity[state.tool] * 100)}%`; }
sizeIn.addEventListener("input", () => { state.sizes[state.tool] = +sizeIn.value; showRulers(); });
opIn.addEventListener("input", () => { state.opacity[state.tool] = opIn.value / 100; showRulers(); });

$("[data-sym]").addEventListener("change", (e) => { state.sym = e.target.checked; $("[data-sym-line]").hidden = !state.sym; });
$("[data-quick]").addEventListener("change", (e) => { state.quick = e.target.checked; });
$("[data-steady]").addEventListener("change", (e) => { state.steady = e.target.checked; });

// ---- drawing ----

let stroke = null;
const toPage = (e) => { const r = page.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
const pressureOf = (e) => (e.pointerType === "mouse" || !e.pressure ? 0.5 : e.pressure);

function composite(withPaper) {
  const c = makeCanvas(), g = c.getContext("2d", { willReadFrequently: true });
  if (withPaper) g.drawImage(paperCanvas, 0, 0);
  flatten(g, state.layers);
  return c;
}

page.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 && e.pointerType === "mouse") return;
  const l = layer();
  if (!l) return;
  const [x, y] = toPage(e);
  if (e.altKey) {
    const d = composite(true).getContext("2d").getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
    pickColour(rgbToHex([d[0], d[1], d[2]]));
    return status(`Picked up ${state.colour}.`);
  }
  if (!l.visible) return status(`“${l.name}” is hidden. Show it (◉) to draw on it.`);
  const before = l.ctx.getImageData(0, 0, W, H);
  if (state.tool === "fill") {
    const sample = composite(false).getContext("2d").getImageData(0, 0, W, H), target = l.ctx.getImageData(0, 0, W, H);
    const r = floodFill(sample, target, x, y, hexToRgb(state.colour), 40);
    if (!r) return;
    l.ctx.putImageData(target, 0, 0);
    return finish(l, before, r, { tool: "fill", layer: l.id, x: Math.floor(x), y: Math.floor(y), colour: state.colour, tolerance: 40 });
  }
  page.setPointerCapture(e.pointerId);
  const action = { tool: state.tool, layer: l.id, colour: state.colour, size: state.sizes[state.tool], opacity: state.opacity[state.tool], sym: state.sym, seed: (Math.random() * 2 ** 31) >>> 0, points: [] };
  stroke = { l, before, action, stamper: Stamper.for(action), rnd: seeded(action.seed), ema: null, dirty: null, still: 0, shape: null, raw: [] };
  wetCtx.clearRect(0, 0, W, H);
  wet.style.opacity = WET.has(action.tool) ? (action.tool === "water" ? Math.min(1, action.opacity * 1.6) : action.opacity) : 1;
  addPoint(x, y, pressureOf(e));
});

function addPoint(x, y, p) {
  const s = stroke;
  s.raw.push([x, y, p]);
  const k = state.steady ? 0.42 : 1;
  s.ema = s.ema ? [s.ema[0] + (x - s.ema[0]) * k, s.ema[1] + (y - s.ema[1]) * k, s.ema[2] + (p - s.ema[2]) * k] : [x, y, p];
  s.action.points.push(s.ema);
  stampOn(s.stamper.push(s.ema));
}

function stampOn(list) {
  const s = stroke, a = s.action;
  if (!list.length) return;
  paint(WET.has(a.tool) ? wetCtx : s.l.ctx, a, list, s.rnd);
  const pad = widthAt(a.tool, a.size, 1) + 4;
  for (const [x, y] of list) {
    const r = { x: x - pad, y: y - pad, w: pad * 2, h: pad * 2 };
    s.dirty = unionRect(s.dirty, r);
    if (a.sym) s.dirty = unionRect(s.dirty, { ...r, x: W - x - pad });
  }
}

page.addEventListener("pointermove", (e) => {
  if (!stroke || stroke.shape) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  const last = stroke.raw.at(-1);
  for (const ev of evs.length ? evs : [e]) { const [x, y] = toPage(ev); addPoint(x, y, pressureOf(ev)); }
  const [x, y] = toPage(e);
  if (Math.hypot(x - last[0], y - last[1]) > 3) armSnap();
});

function armSnap() {
  clearTimeout(stroke.still);
  if (!state.quick || stroke.action.tool === "eraser") return;
  stroke.still = setTimeout(() => {
    if (!stroke) return;
    const shape = recognise(stroke.action.points);
    if (!shape) return;
    // Redraw the stroke as the clean shape.
    const s = stroke;
    s.l.ctx.putImageData(s.before, 0, 0);
    wetCtx.clearRect(0, 0, W, H);
    s.shape = shape;
    s.action.points = shapePoints(shape, 0.6, 2);
    s.stamper = Stamper.for(s.action); s.rnd = seeded(s.action.seed); s.dirty = null;
    for (const p of s.action.points) stampOn(s.stamper.push(p));
    const chip = $("[data-snap]");
    chip.textContent = { line: "Straight line", ellipse: "Ellipse", rect: "Box" }[shape.kind];
    chip.hidden = false;
  }, 480);
}

function endStroke() {
  if (!stroke) return;
  const s = stroke;
  clearTimeout(s.still);
  $("[data-snap]").hidden = true;
  if (!s.shape) { const lastRaw = s.raw.at(-1); s.action.points.push(lastRaw); stampOn(s.stamper.push(lastRaw)); }
  if (WET.has(s.action.tool)) layDown(s.l.ctx, wet, s.action);
  stroke = null;
  const r = s.dirty;
  if (r) finish(s.l, s.before, r, s.action);
}
page.addEventListener("pointerup", endStroke);
page.addEventListener("pointercancel", endStroke);

function crop(img, r) {
  const out = new ImageData(r.w, r.h);
  for (let y = 0; y < r.h; y++) out.data.set(img.data.subarray(((r.y + y) * W + r.x) * 4, ((r.y + y) * W + r.x + r.w) * 4), y * r.w * 4);
  return out;
}

function finish(l, before, rect, action) {
  const r = clampRect(rect, W, H);
  if (!r) return;
  commit(history, { layer: l.id, rect: r, before: crop(before, r), after: l.ctx.getImageData(r.x, r.y, r.w, r.h), action }, 80);
  timeline.push(action);
  trimHistory();
  save();
}

/** Keeps undo memory reasonable: drop the oldest steps past ~200 MB of pixels. */
function trimHistory() {
  let bytes = history.done.reduce((s, e) => s + e.rect.w * e.rect.h * 8, 0);
  while (bytes > 2e8 && history.done.length > 5) { const e = history.done.shift(); bytes -= e.rect.w * e.rect.h * 8; }
}

function stepBack(redoing) {
  const e = redoing ? redo(history) : undo(history);
  if (!e) return status(redoing ? "Nothing to redo." : "Nothing to undo.");
  const l = layer(e.layer);
  if (!l) return stepBack(redoing);
  l.ctx.putImageData(redoing ? e.after : e.before, e.rect.x, e.rect.y);
  if (redoing) timeline.push(e.action);
  else { const i = timeline.lastIndexOf(e.action); if (i >= 0) timeline.splice(i, 1); }
  save();
}

// ---- keys ----

document.addEventListener("keydown", (e) => {
  if (e.target.closest?.("input:not([type=range]):not([type=checkbox]), select, textarea")) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); return stepBack(e.shiftKey); }
  if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); return stepBack(true); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tool = Object.entries(TOOLS).find(([, t]) => t.key === k);
  if (tool) return pickTool(tool[0]);
  if (k === "[" || k === "]") {
    const v = state.sizes[state.tool], next = Math.max(1, Math.min(120, Math.round(k === "]" ? v * 1.2 + 1 : v / 1.2 - 1)));
    state.sizes[state.tool] = next; sizeIn.value = next; showRulers();
  }
  if (k === "s") { const c = $("[data-sym]"); c.checked = !c.checked; c.dispatchEvent(new Event("change")); }
});
document.addEventListener("keydown", (e) => { if (e.key === "Alt") page.classList.add("picking"); });
document.addEventListener("keyup", (e) => { if (e.key === "Alt") page.classList.remove("picking"); });

// ---- save / export ----

function stamp() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

$("[data-png]").addEventListener("click", () => composite(true).toBlob((b) => download(b, `doodle-${stamp()}.png`), "image/png"));
$("[data-new]").addEventListener("click", () => {
  if (!confirm("Start a new page? This one will be cleared (save the picture first if you want it).")) return;
  for (const l of state.layers) l.ctx.clearRect(0, 0, W, H);
  history = newLog(); timeline = [];
  save(); status("A fresh page.");
});

// The timelapse: replay every action from a blank page.
const lapse = $("[data-lapse]"), lapseCanvas = $("[data-lapse-canvas]");
lapseCanvas.width = 800; lapseCanvas.height = 550;
$("[data-lapse-close]").addEventListener("click", () => lapse.close());
$("[data-watch]").addEventListener("click", () => {
  if (!timeline.length) return status("Draw something first, then watch it come together.");
  lapse.showModal();
  const frames = timelapseFrames(timeline, 90), replay = new Replay(state.layers.map(({ id, visible, opacity }) => ({ id, visible, opacity })));
  const g = lapseCanvas.getContext("2d");
  let f = 0;
  $("[data-lapse-note]").textContent = `${timeline.length} steps`;
  const step = () => {
    if (!lapse.open) return;
    if (f < frames.length) replay.until(timeline, frames[f++].upTo);
    g.drawImage(paperCanvas, 0, 0, 800, 550);
    const flat = makeCanvas(); flatten(flat.getContext("2d"), replay.layers);
    g.drawImage(flat, 0, 0, 800, 550);
    if (f < frames.length) setTimeout(step, 66);
    else $("[data-lapse-note]").textContent = `${timeline.length} steps · done`;
  };
  step();
});

$("[data-gif]").addEventListener("click", async () => {
  if (!timeline.length) return status("Draw something first, then save its timelapse.");
  status("Making the GIF…");
  await new Promise((r) => setTimeout(r, 30));
  const GW = 480, GH = 330, frames = [], plan = timelapseFrames(timeline, 40);
  const replay = new Replay(state.layers.map(({ id, visible, opacity }) => ({ id, visible, opacity })));
  const small = makeCanvas(GW, GH), g = small.getContext("2d", { willReadFrequently: true });
  for (const fr of plan) {
    replay.until(timeline, fr.upTo);
    g.drawImage(paperCanvas, 0, 0, GW, GH);
    const flat = makeCanvas(); flatten(flat.getContext("2d"), replay.layers);
    g.drawImage(flat, 0, 0, GW, GH);
    frames.push(g.getImageData(0, 0, GW, GH));
  }
  for (let i = 0; i < 10; i++) frames.push(frames.at(-1));   // hold the finished picture
  const { bytes } = encodeGif(frames, { delay: 12, background: hexToRgb(PAPERS[state.paper].colour) });
  download(new Blob([bytes], { type: "image/gif" }), `doodle-timelapse-${stamp()}.gif`);
  status("Timelapse saved.");
});

// Autosave in IndexedDB: layers as PNGs, settings, and the timelapse steps (when they're not huge).
const DB = "doodle-desk", STORE = "page";
const idb = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function idbPut(value) { const db = await idb(); await new Promise((res, rej) => { const t = db.transaction(STORE, "readwrite"); t.objectStore(STORE).put(value, "current"); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
async function idbGet() { const db = await idb(); return new Promise((res) => { const r = db.transaction(STORE).objectStore(STORE).get("current"); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); }

function save() {
  clearTimeout(dirtyTimer);
  dirtyTimer = setTimeout(async () => {
    try {
      const layers = await Promise.all(state.layers.map(async (l) => ({ id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, png: await new Promise((r) => l.canvas.toBlob(r, "image/png")) })));
      const steps = JSON.stringify(timeline);
      await idbPut({ v: 1, paper: state.paper, ruling: state.ruling, current: state.current, layers, timeline: steps.length < 6e6 ? steps : "[]" });
    } catch { /* storage full or blocked: the page still works, it just won't come back */ }
  }, 1200);
}

async function restore() {
  const saved = await idbGet().catch(() => null);
  if (!saved?.layers?.length) {
    addLayer("colour", "Colour"); addLayer("sketch", "Sketch"); addLayer("ink", "Ink");
    return false;
  }
  state.paper = PAPERS[saved.paper] ? saved.paper : "cream";
  state.ruling = RULINGS[saved.ruling] ? saved.ruling : "plain";
  for (const s of saved.layers) {
    const l = addLayer(s.id, s.name);
    l.visible = s.visible !== false; l.opacity = Number.isFinite(s.opacity) ? s.opacity : 1;
    if (s.png) { const img = await createImageBitmap(s.png); l.ctx.drawImage(img, 0, 0); }
  }
  state.current = layer(saved.current) ? saved.current : state.layers.at(-1).id;
  try { timeline = JSON.parse(saved.timeline || "[]"); } catch { timeline = []; }
  return true;
}

function status(text) { $("[data-status]").textContent = text; }

(async () => {
  const back = await restore();
  syncPaper(); drawPaper(); renderStack(); pickColour(state.colour); pickTool("pencil");
  if (back) status("Welcome back: your page was right where you left it.");
})();
