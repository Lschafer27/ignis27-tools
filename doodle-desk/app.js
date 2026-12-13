// Doodle Desk: the page. MIT licence.
import { PANS, TOOLS, PAPERS, RULINGS, SHAPES, recognise, shapePoints, shapePaths, dragBox, floodFill, hexToRgb, rgbToHex, widthAt, bounds, clampRect, unionRect, thin, pointInPoly, polyArea, placePoint, placedBounds, newLog, commit, undo, redo, timelapseFrames } from "./core.js";
import { W, H, WET, Stamper, paint, layDown, seeded, makeCanvas, flatten, Replay, drawShape, drawPoly, pieceRect, cutPiece, placePiece, applyLift } from "./brushes.js";
import { encodeGif } from "../planet-forge/core.js";

const $ = (s, el = document) => el.querySelector(s);
const page = $("[data-page]"), wet = $("[data-wet]"), paperCanvas = $("[data-paper]");
wet.width = paperCanvas.width = W; wet.height = paperCanvas.height = H;
const wetCtx = wet.getContext("2d");

const state = {
  tool: "pencil", colour: PANS[0][1], sizes: {}, opacity: {}, sym: false, quick: true, steady: true,
  paper: "cream", ruling: "plain", layers: [], current: "sketch",
  shape: "rect", shapeStyle: "outline", shapeMode: "add", sides: 5,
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
    li.addEventListener("pointerdown", (e) => { if (!e.target.closest("button, input")) { settle(false); state.current = l.id; renderSheets(); status(`Drawing on “${l.name}”.`); } });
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
      if (sel?.layer === l.id) cancelSel();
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
  b.className = "paper-pick"; b.style.background = p.colour; b.title = p.label; b.setAttribute("role", "radio"); b.dataset.paperId = id;
  b.addEventListener("click", () => { state.paper = id; syncPaper(); drawPaper(); save(); });
  papers.append(b);
}
const ruling = $("[data-ruling]");
for (const [id, label] of Object.entries(RULINGS)) ruling.append(new Option(label, id));
ruling.addEventListener("change", () => { state.ruling = ruling.value; drawPaper(); save(); });
function syncPaper() { papers.querySelectorAll(".paper-pick").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.paperId === state.paper))); ruling.value = state.ruling; }

// ---- tools (the cup) ----

const TOOL_ART = {
  pencil: (c) => `<path d="M6 30h8v150H6z" fill="#f2c14e"/><path d="M6 30h3v150H6z" fill="#e0a82e"/><path d="M6 30l4-22 4 22z" fill="#f0d9b5"/><path d="M8.6 15l1.4-7 1.4 7z" fill="#3a3a3a"/><rect x="6" y="180" width="8" height="10" fill="#c7c7c7"/><rect x="6" y="190" width="8" height="8" rx="2" fill="#f19aa8"/>`,
  ink: (c) => `<rect x="5.5" y="34" width="9" height="160" rx="3" fill="#24222a"/><rect x="5.5" y="60" width="9" height="4" fill="#c9a24b"/><path d="M6.5 34l3.5-26 3.5 26z" fill="#c9ccd0"/><path d="M9.4 18l.6-10 .6 10z" fill="#24222a"/>`,
  marker: (c) => `<rect x="3" y="40" width="14" height="150" rx="5" fill="#f4f1ea" stroke="#bdb6a8"/><rect x="3" y="150" width="14" height="40" rx="5" fill="${c}"/><path d="M5 40l2-14h6l2 14z" fill="#d8d2c6"/><path d="M7.5 26l1-12h3l1 12z" fill="${c}"/>`,
  water: (c) => `<rect x="7" y="58" width="6" height="140" rx="3" fill="#b5703c"/><rect x="6" y="40" width="8" height="20" rx="1" fill="#c9ccd0"/><path d="M6 40c0-12 2-24 4-32 2 8 4 20 4 32z" fill="${c}"/>`,
  eraser: (c) => `<rect x="4" y="44" width="12" height="150" rx="3" fill="#5fa8d3"/><rect x="4" y="20" width="12" height="26" rx="3" fill="#f6b8c0"/><rect x="4" y="44" width="12" height="6" fill="#e4e8eb"/>`,
  shape: () => `<rect x="2.5" y="8" width="15" height="190" rx="2" fill="#86dcbc" fill-opacity=".8" stroke="#3f9c7c" stroke-width=".8"/><path d="M2.5 80h4M2.5 90h2.5M2.5 100h4M2.5 110h2.5M2.5 120h4M2.5 130h2.5M2.5 140h4" stroke="#3f9c7c" stroke-width=".7"/><circle cx="10" cy="24" r="4.2" fill="#14302a" fill-opacity=".6"/><rect x="6" y="36" width="8" height="8" fill="#14302a" fill-opacity=".6"/><path d="M10 50l4.5 8h-9z" fill="#14302a" fill-opacity=".6"/><path d="M10 63l1.3 2.8 3 .3-2.3 2 .7 3-2.7-1.6-2.7 1.6.7-3-2.3-2 3-.3z" fill="#14302a" fill-opacity=".6"/>`,
  lasso: () => `<path d="M10 4C12.4 30 13.2 80 12.6 120H7.4C6.8 80 7.6 30 10 4z" fill="#d5dade" stroke="#8d949a" stroke-width=".8"/><path d="M10 6V120" stroke="#9aa1a7" stroke-width=".8"/><circle cx="10" cy="118" r="2.4" fill="#6b7177"/><path d="M4.5 124C1.5 146 2.5 172 5.5 196H9.4V124zM15.5 124c3 22 2 48-1 72h-3.9V124z" fill="#e24a33"/>`,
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
  if (state.tool === "lasso" && id !== "lasso") settle(false);
  state.tool = id;
  page.style.cursor = "";
  $("[data-stencil]").hidden = id !== "shape";
  const size = $("[data-size]"), op = $("[data-opacity]");
  size.disabled = id === "fill" || id === "lasso"; op.disabled = id === "eraser" || id === "fill" || id === "lasso";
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
function showRulers() { $("[data-size-out]").textContent = state.tool === "fill" || state.tool === "lasso" ? "" : `${state.sizes[state.tool]} px`; $("[data-opacity-out]").textContent = `${Math.round(state.opacity[state.tool] * 100)}%`; }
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
  if (state.tool === "lasso") { page.setPointerCapture(e.pointerId); return lassoDown(e, x, y); }
  if (!l.visible) return status(`“${l.name}” is hidden. Show it (◉) to draw on it.`);
  const before = l.ctx.getImageData(0, 0, W, H);
  if (state.tool === "shape") { page.setPointerCapture(e.pointerId); return shapeDown(l, before, x, y); }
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
  if (state.tool === "lasso") {
    const [x, y] = toPage(e);
    if (dragging || lassoing) return lassoMove(e, x, y);
    page.style.cursor = sel && pointInPoly(x, y, selPoly()) ? "move" : "";
    return;
  }
  if (shaping) { const [x, y] = toPage(e); return shapeMove(e, x, y); }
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
  if (state.tool === "lasso") return lassoUp();
  if (shaping) return shapeUp();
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
  syncUndo();
  save();
}

/** Keeps undo memory reasonable: drop the oldest steps past ~200 MB of pixels. */
function trimHistory() {
  let bytes = history.done.reduce((s, e) => s + e.rect.w * e.rect.h * 8, 0);
  while (bytes > 2e8 && history.done.length > 5) { const e = history.done.shift(); bytes -= e.rect.w * e.rect.h * 8; }
}

function stepBack(redoing) {
  lassoing = null;
  if (sel?.lift && !redoing) { cancelSel(); return status("Put the piece back where it was."); }
  if (sel) cancelSel();
  const e = redoing ? redo(history) : undo(history);
  if (!e) return status(redoing ? "Nothing to redo." : "Nothing to undo.");
  const l = layer(e.layer);
  if (!l) return stepBack(redoing);
  l.ctx.putImageData(redoing ? e.after : e.before, e.rect.x, e.rect.y);
  if (redoing) timeline.push(e.action);
  else { const i = timeline.lastIndexOf(e.action); if (i >= 0) timeline.splice(i, 1); }
  syncUndo();
  save();
}

// ---- keys ----

document.addEventListener("keydown", (e) => {
  if (e.target.closest?.("input:not([type=range]):not([type=checkbox]), select, textarea")) return;
  const k = e.key.toLowerCase();
  if (sel || lassoing) {
    if (e.key === "Escape") { e.preventDefault(); return cancelSel(); }
    if (e.key === "Enter") { e.preventDefault(); return settle(false); }
    if (sel && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); return selAct("clear"); }
  }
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

$("[data-png]").addEventListener("click", () => settle(false) || composite(true).toBlob((b) => download(b, `doodle-${stamp()}.png`), "image/png"));
$("[data-new]").addEventListener("click", () => {
  if (!confirm("Start a new page? This one will be cleared (save the picture first if you want it).")) return;
  cancelSel();
  for (const l of state.layers) l.ctx.clearRect(0, 0, W, H);
  history = newLog(); timeline = []; syncUndo();
  save(); status("A fresh page.");
});

// The timelapse: replay every action from a blank page.
const lapse = $("[data-lapse]"), lapseCanvas = $("[data-lapse-canvas]");
lapseCanvas.width = 800; lapseCanvas.height = 550;
$("[data-lapse-close]").addEventListener("click", () => lapse.close());
$("[data-watch]").addEventListener("click", () => {
  settle(false);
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
  settle(false);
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
    if (sel?.lift) return save();   // a piece is in the air: save once it's put down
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

// ---- the stencil ----

let shaping = null;
function shapeDown(l, before, x, y) {
  shaping = { l, before, start: [x, y], action: { tool: "shape", layer: l.id, kind: state.shape, style: state.shapeStyle, mode: state.shapeMode, sides: state.sides,
    colour: state.colour, size: state.sizes.shape, opacity: state.opacity.shape, sym: state.sym, a: [x, y], b: [x, y] } };
  wet.style.opacity = 1; wet.style.mixBlendMode = "normal";
}
function shapeMove(e, x, y) {
  const s = shaping, box = dragBox(s.start, [x, y], { square: e.shiftKey, centre: e.altKey, kind: s.action.kind });
  s.action.a = box.a; s.action.b = box.b;
  wetCtx.clearRect(0, 0, W, H);
  // Cut mode previews as a pale red shape; the real thing rubs out.
  drawShape(wetCtx, s.action.mode === "cut" ? { ...s.action, mode: "add", colour: "#d23c3c", opacity: 0.35 } : s.action);
}
function shapeUp() {
  const s = shaping, a = s.action;
  shaping = null;
  wetCtx.clearRect(0, 0, W, H);
  if (Math.abs(a.a[0] - a.b[0]) < 3 && Math.abs(a.a[1] - a.b[1]) < 3) return status("Drag to draw the shape.");
  drawShape(s.l.ctx, a);
  let r = bounds(shapePaths(a.kind, a.a, a.b, { sides: a.sides, width: a.size }).flatMap((p) => p.pts), a.size + 2);
  if (a.sym) r = unionRect(r, { ...r, x: W - r.x - r.w });
  finish(s.l, s.before, r, a);
}

const pathD = (pts, closed) => "M" + pts.map(([x, y]) => `${+x.toFixed(1)},${+y.toFixed(1)}`).join("L") + (closed ? "Z" : "");
function renderStencil() {
  $("[data-shapes]").replaceChildren(...Object.entries(SHAPES).map(([id, label]) => {
    const b = document.createElement("button");
    b.className = "hole"; b.title = label; b.setAttribute("role", "radio"); b.setAttribute("aria-label", label); b.setAttribute("aria-checked", String(id === state.shape));
    const d = shapePaths(id, [6, 6], [26, 26], { sides: state.sides, width: 2 }).map((p) => pathD(p.pts, p.closed)).join("");
    b.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${d}"/></svg>`;
    b.addEventListener("click", () => { state.shape = id; renderStencil(); status(`${label}: drag on the page.`); });
    return b;
  }));
  for (const [sel_, key] of [["[data-shape-style]", "shapeStyle"], ["[data-shape-mode]", "shapeMode"]])
    $(sel_).querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.v === state[key])));
  $("[data-sides-row]").hidden = !["polygon", "star"].includes(state.shape);
  $("[data-sides-out]").textContent = state.shape === "star" ? `${state.sides} points` : `${state.sides} sides`;
}
for (const [sel_, key] of [["[data-shape-style]", "shapeStyle"], ["[data-shape-mode]", "shapeMode"]])
  $(sel_).addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { state[key] = b.dataset.v; renderStencil(); } });
$("[data-sides]").addEventListener("input", (e) => { state.sides = +e.target.value; renderStencil(); });

// ---- scissors ----

let sel = null, lassoing = null, dragging = null;
const newSel = (layerId, poly) => ({ layer: layerId, poly, r0: pieceRect(poly), t: { dx: 0, dy: 0, s: 1, rot: 0, fx: false, fy: false }, copy: false, lift: null });
const selPoly = () => sel.poly.map((p) => placePoint(p, sel.r0, sel.t));
const moved = (t) => t.dx || t.dy || t.s !== 1 || t.rot || t.fx || t.fy;

function drawSel() {
  const svg = $("[data-sel]"), bar = $("[data-sel-bar]");
  if (!sel && !lassoing) { svg.style.display = "none"; bar.hidden = true; return; }
  svg.style.display = ""; bar.hidden = !sel;
  const d = lassoing ? pathD(lassoing, false) : pathD(selPoly(), true);
  svg.querySelectorAll("[data-ants]").forEach((p) => p.setAttribute("d", d));
  const handles = svg.querySelectorAll("[data-handle]");
  handles.forEach((h) => (h.style.display = sel ? "" : "none"));
  if (!sel) return;
  const r = sel.r0, k = 1 / Math.max(0.05, sel.t.s);
  const corner = placePoint([r.x + r.w, r.y + r.h], r, sel.t), top = placePoint([r.x + r.w / 2, r.y - 46 * k], r, sel.t), topEdge = placePoint([r.x + r.w / 2, r.y], r, sel.t);
  svg.querySelector('[data-handle="scale"]').setAttribute("transform", `translate(${corner[0]} ${corner[1]})`);
  svg.querySelector('[data-handle="rotate"]').setAttribute("transform", `translate(${top[0]} ${top[1]})`);
  svg.querySelector("[data-stalk]").setAttribute("d", pathD([topEdge, top], false));
}

function lift() {
  if (!sel || sel.lift) return;
  const l = layer(sel.layer), before = l.ctx.getImageData(0, 0, W, H), cut = cutPiece(l.ctx, sel.poly);
  if (!cut) return;
  if (!sel.copy) drawPoly(l.ctx, { poly: sel.poly, mode: "clear" });
  sel.lift = { before, ...cut };
  wet.style.opacity = 1; wet.style.mixBlendMode = "normal";
}
function showPiece() {
  wetCtx.clearRect(0, 0, W, H);
  if (sel?.lift) placePiece(wetCtx, sel.lift.piece, sel.lift.r, sel.t);
  drawSel();
}

/** Puts a lifted piece down (one undo step). keep: the outline stays round the piece where it landed. */
function settle(keep = true) {
  if (!sel) { lassoing = null; drawSel(); return; }
  if (sel.lift) {
    const l = layer(sel.layer), { before, r } = sel.lift;
    wetCtx.clearRect(0, 0, W, H);
    l.ctx.putImageData(before, 0, 0);
    if (sel.copy || moved(sel.t)) {
      const action = { tool: "lift", layer: l.id, poly: sel.poly, copy: sel.copy, ...sel.t };
      applyLift(l.ctx, action);
      const landed = selPoly();
      finish(l, before, unionRect(r, placedBounds(r, sel.t)), action);
      sel = keep && pieceRect(landed) ? newSel(l.id, landed) : null;
    } else sel = keep ? newSel(l.id, sel.poly) : null;
  } else if (!keep) sel = null;
  drawSel();
}
function cancelSel() {
  if (sel?.lift) { layer(sel.layer)?.ctx.putImageData(sel.lift.before, 0, 0); wetCtx.clearRect(0, 0, W, H); }
  sel = null; lassoing = null; dragging = null;
  drawSel();
}

function selAct(what) {
  if (!sel) return;
  if (["fill", "clear", "keep"].includes(what)) {
    settle(true);
    if (!sel) return;
    const l = layer(sel.layer), before = l.ctx.getImageData(0, 0, W, H);
    const action = { tool: "poly", layer: l.id, mode: what, poly: sel.poly, colour: state.colour, opacity: 1 };
    drawPoly(l.ctx, action);
    finish(l, before, what === "keep" ? { x: 0, y: 0, w: W, h: H } : pieceRect(sel.poly), action);
    if (what !== "fill") cancelSel();
    status({ fill: "Filled the piece.", clear: "Cut out and thrown away.", keep: "Kept only the piece; everything else on this sheet is gone." }[what]);
    return;
  }
  if (what === "done") return settle(false);
  if (what === "copy") { settle(true); if (!sel) return; sel.copy = true; sel.t.dx = 28; sel.t.dy = 28; lift(); showPiece(); return status("A copy: drag it where you want it."); }
  lift();
  if (what === "flipx") sel.t.fx = !sel.t.fx;
  if (what === "flipy") sel.t.fy = !sel.t.fy;
  if (what === "turn") sel.t.rot = (sel.t.rot || 0) + Math.PI / 2;
  showPiece();
}
$("[data-sel-bar]").addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) selAct(b.dataset.act); });

function lassoDown(e, x, y) {
  const h = e.target.closest?.("[data-handle]")?.dataset.handle;
  if (sel && (h || pointInPoly(x, y, selPoly()))) { lift(); dragging = { mode: h || "move", start: [x, y], t0: { ...sel.t } }; return; }
  if (sel) settle(false);
  const l = layer();
  if (!l.visible) return status(`“${l.name}” is hidden. Show it (◉) to cut from it.`);
  lassoing = [[x, y]];
  drawSel();
}
function lassoMove(e, x, y) {
  if (dragging) {
    const { t0, start: [sx, sy] } = dragging, r = sel.r0, c = [r.x + r.w / 2 + t0.dx, r.y + r.h / 2 + t0.dy];
    if (dragging.mode === "move") { sel.t.dx = t0.dx + x - sx; sel.t.dy = t0.dy + y - sy; }
    else if (dragging.mode === "scale") sel.t.s = Math.max(0.05, Math.min(20, t0.s * Math.hypot(x - c[0], y - c[1]) / Math.max(1, Math.hypot(sx - c[0], sy - c[1]))));
    else {
      let rot = t0.rot + Math.atan2(y - c[1], x - c[0]) - Math.atan2(sy - c[1], sx - c[0]);
      if (e.shiftKey) rot = Math.round(rot / (Math.PI / 12)) * (Math.PI / 12);
      sel.t.rot = rot;
    }
    return showPiece();
  }
  lassoing.push([x, y]);
  drawSel();
}
function lassoUp() {
  if (dragging) { dragging = null; return; }
  if (!lassoing) return;
  const poly = thin(lassoing, 3);
  lassoing = null;
  if (poly.length < 3 || polyArea(poly) < 64 || !pieceRect(poly)) { sel = null; drawSel(); return status("Draw all the way round what you want to cut out."); }
  sel = newSel(state.current, poly);
  drawSel();
  status("Drag the piece to move it. The round handle turns it (Shift: 15° steps), the square one sizes it. Enter puts it down, Esc lets go.");
}

// ---- undo / redo buttons ----

const undoBtn = $("[data-undo]"), redoBtn = $("[data-redo]");
function syncUndo() {
  undoBtn.disabled = !history.done.length; redoBtn.disabled = !history.undone.length;
  undoBtn.title = `Undo (Ctrl+Z)${history.done.length ? ` · ${history.done.length} step${history.done.length > 1 ? "s" : ""} back` : ""}`;
  redoBtn.title = `Redo (Ctrl+Shift+Z)${history.undone.length ? ` · ${history.undone.length} to redo` : ""}`;
}
undoBtn.addEventListener("click", () => stepBack(false));
redoBtn.addEventListener("click", () => stepBack(true));

function status(text) { $("[data-status]").textContent = text; }

(async () => {
  const back = await restore();
  syncPaper(); drawPaper(); renderStack(); pickColour(state.colour); renderStencil(); pickTool("pencil"); syncUndo();
  if (back) status("Welcome back: your page was right where you left it.");
})();
