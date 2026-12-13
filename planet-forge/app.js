// Planet Forge: the page. All planet work is in core.js. MIT licence, Ignis27 Studios.
import { KINDS, RAMP_LABELS, COLOR_LABELS, SPRITE_DEFAULTS, hasSea, resolve, makeSurface, heightImage, cloudImage, normalImage, renderSphere,
  spinFrames, buildSheet, sheetJson, scaleImage, encodeGif, importNotes, hexRgb } from "./core.js";
import { makeZip } from "../shared/zip.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const st = {
  o: { kind: "terran", seed: "kepler-7", detail: 1, steps: 0, hue: 0, ramps: {}, colors: {} },
  s: { ...SPRITE_DEFAULTS, frames: 48 },
  fps: 8, zoom: 4, playing: !reduceMotion, frame: 0,
};
let surface = null, frames = [], sheet = null;

// ---- seeds -------------------------------------------------------------------------------------------------------
const SYL = ["ka", "ve", "lo", "ri", "tha", "mor", "sel", "qua", "dra", "nim", "os", "pel", "zan", "ur", "ix", "bel", "tor", "ae"];
function newSeed() {
  const r = (n) => Math.floor(Math.random() * n);
  const w = SYL[r(SYL.length)] + SYL[r(SYL.length)] + (r(2) ? SYL[r(SYL.length)] : "");
  return `${w}-${1 + r(999)}`;
}

// ---- controls ----------------------------------------------------------------------------------------------------
for (const [id, k] of Object.entries(KINDS)) $("[data-kind]").add(new Option(k.label, id));
function kindDefaults() {
  const K = KINDS[st.o.kind];
  Object.assign(st.o, { sea: K.sea ?? 0.5, clouds: K.clouds ?? 0, caps: K.caps ?? 0, craters: K.craters ?? 40, spots: K.spots ?? 1, ramps: {}, colors: {} });
}
const fmt = { detail: (v) => `${(+v).toFixed(2)}×`, sea: (v) => Math.round(v * 100) + "%", clouds: (v) => Math.round(v * 100) + "%",
  caps: (v) => Math.round(v * 100) + "%", craters: (v) => v, spots: (v) => v, hue: (v) => `${v > 0 ? "+" : ""}${v}°`,
  tilt: (v) => `${v}°`, ring: (v) => (+v ? Math.round(v * 100) + "%" : "none"), ringOpen: (v) => `${v}°`, moons: (v) => (+v ? v : "none"), light: (v) => `${v}°`, ambient: (v) => Math.round(v * 100) + "%", glow: (v) => Math.round(v * 100) + "%" };
function showControls() {
  $("[data-kind]").value = st.o.kind;
  $("[data-seed]").value = st.o.seed;
  $$("[data-o]").forEach((el) => { el.value = st.o[el.dataset.o]; });
  $$("[data-s]").forEach((el) => { if (el.type === "checkbox") el.checked = !!st.s[el.dataset.s]; else el.value = st.s[el.dataset.s]; });
  $$("[data-out]").forEach((el) => (el.textContent = fmt[el.dataset.out](st.o[el.dataset.out])));
  $$("[data-out-s]").forEach((el) => (el.textContent = fmt[el.dataset.outS](st.s[el.dataset.outS])));
  $$("[data-only]").forEach((el) => {
    const k = el.dataset.only;
    el.hidden = k === "sea" ? !hasSea(st.o.kind) : k === "craters" ? st.o.kind !== "rock" : st.o.kind !== "gas";
  });
  palette();
}
/** Colour pickers for every ramp stop and named colour of the current kind (before the hue shift). */
function palette() {
  const box = $("[data-palette]"); box.textContent = "";
  const base = resolve({ ...st.o, hue: 0 });
  for (const [k, stops] of Object.entries(base.ramps)) {
    const div = document.createElement("div"); div.className = "ramp";
    const lab = document.createElement("span"); lab.textContent = RAMP_LABELS[k] || k;
    const sw = document.createElement("div"); sw.className = "swatches";
    stops.forEach(([s, c], i) => {
      const inp = document.createElement("input"); inp.type = "color"; inp.value = c; inp.title = `${RAMP_LABELS[k] || k}, stop ${i + 1}`;
      inp.addEventListener("input", () => {
        st.o.ramps[k] = (st.o.ramps[k] ?? stops.map((p) => [...p])).map((p, j) => (j === i ? [p[0], inp.value] : p));
        regen();
      });
      sw.append(inp);
    });
    div.append(lab, sw); box.append(div);
  }
  const singles = document.createElement("div"); singles.className = "singles";
  for (const [k, c] of Object.entries(base.colors)) {
    if (k === "ice" && !(st.o.caps > 0)) continue;
    if (k === "cloud" && !(st.o.clouds > 0)) continue;
    const lab = document.createElement("label");
    const inp = document.createElement("input"); inp.type = "color"; inp.value = c;
    inp.addEventListener("input", () => { st.o.colors[k] = inp.value; regen(); });
    lab.append(inp, document.createTextNode(COLOR_LABELS[k] || k)); singles.append(lab);
  }
  box.append(singles);
}

$("[data-kind]").addEventListener("change", (e) => { st.o.kind = e.target.value; kindDefaults(); showControls(); regen(); });
$("[data-seed]").addEventListener("input", (e) => { st.o.seed = e.target.value; regen(); });
$("[data-reseed]").addEventListener("click", () => { st.o.seed = newSeed(); showControls(); regen(); });
$("[data-surprise]").addEventListener("click", () => {
  const ks = Object.keys(KINDS);
  st.o.kind = ks[Math.floor(Math.random() * ks.length)]; kindDefaults();
  st.o.seed = newSeed(); st.o.hue = Math.round((Math.random() - 0.5) * 60);
  showControls(); regen();
});
$("[data-reset-colours]").addEventListener("click", () => { st.o.ramps = {}; st.o.colors = {}; st.o.hue = 0; showControls(); regen(); });
$$("[data-o]").forEach((el) => el.addEventListener("input", () => {
  st.o[el.dataset.o] = Number(el.value);
  const out = $(`[data-out="${el.dataset.o}"]`); if (out) out.textContent = fmt[el.dataset.o](st.o[el.dataset.o]);
  if (el.dataset.o === "clouds" || el.dataset.o === "caps") palette();
  regen();
}));
$$("[data-s]").forEach((el) => el.addEventListener("input", () => {
  const k = el.dataset.s;
  st.s[k] = el.type === "checkbox" ? el.checked : el.type === "color" ? el.value : Number(el.value);
  if (k === "frames") st.s.frames = Math.max(4, Math.min(240, st.s.frames || 48));
  const out = $(`[data-out-s="${k}"]`); if (out) out.textContent = fmt[k](st.s[k]);
  if (k === "size") regen(); else respin();
}));

// ---- making ------------------------------------------------------------------------------------------------------
const previewWidth = () => (st.s.size > 96 ? 1024 : 512);
let regenTimer = 0, spinTimer = 0;
function regen() { clearTimeout(regenTimer); regenTimer = setTimeout(() => { surface = makeSurface({ ...st.o, width: previewWidth() }); drawMaps(); respinNow(); }, 60); }
function respin() { clearTimeout(spinTimer); spinTimer = setTimeout(respinNow, 30); }
function respinNow() {
  if (!surface) return;
  frames = spinFrames(surface, st.s.frames, st.s);
  sheet = buildSheet(frames, Math.min(st.s.frames, Math.ceil(Math.sqrt(st.s.frames * 2))));
  st.frame %= frames.length;
  sizePlanet(); drawPlanet(); drawSheet();
}

// ---- drawing -----------------------------------------------------------------------------------------------------
function toCanvas(img, canvas = document.createElement("canvas")) {
  canvas.width = img.width; canvas.height = img.height;
  canvas.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
  return canvas;
}
function drawMaps() {
  const t = $("[data-texture]"), W = surface.width, H = surface.height, src = toCanvas(surface);
  t.width = W * 2; t.height = H;
  const x = t.getContext("2d"); x.drawImage(src, 0, 0); x.drawImage(src, W, 0);
  x.setLineDash([6, 6]); x.strokeStyle = "rgba(255,255,255,.75)"; x.lineWidth = Math.max(1, W / 512);
  x.beginPath(); x.moveTo(W + 0.5, 0); x.lineTo(W + 0.5, H); x.stroke();
  toCanvas(heightImage(surface), $("[data-heights]"));
}
function sizePlanet() {
  const lens = $("[data-lens]"), room = lens ? Math.min(lens.clientWidth, lens.clientHeight) * 0.72 : Math.max(320, Math.min(640, innerHeight - 330));
  const cv = $("[data-planet]"), S = st.s.size, z = Math.max(1, Math.min(st.zoom, Math.floor(room / S)));
  cv.width = S; cv.height = S; cv.style.width = cv.style.height = S * z + "px";
  $("[data-zoom-out]").textContent = z + "×";
}
function drawPlanet() {
  if (!frames.length) return;
  $("[data-planet]").getContext("2d").putImageData(new ImageData(frames[st.frame].data, st.s.size, st.s.size), 0, 0);
  $("[data-turn]").textContent = `frame ${st.frame + 1} / ${frames.length} · one turn = ${(frames.length / st.fps).toFixed(1)} s`;
}
function drawSheet() {
  const cv = $("[data-sheet]"); toCanvas(sheet.sheet, cv);
  const z = 1;   // the plate scales it down to fit; the download is full size
  cv.style.width = sheet.sheet.width * z + "px"; cv.style.height = sheet.sheet.height * z + "px";
  $("[data-sheet-dims]").textContent = `${sheet.sheet.width}×${sheet.sheet.height} · ${sheet.frames} frames of ${sheet.frameW}×${sheet.frameH}, ${sheet.cols} per row`;
}

let last = 0;
function loop(t) {
  if (st.playing && frames.length && t - last >= 1000 / st.fps) { last = t; st.frame = (st.frame + 1) % frames.length; drawPlanet(); }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
const playBtn = $("[data-play]");
function showPlay() { playBtn.textContent = st.playing ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(st.playing)); }
playBtn.addEventListener("click", () => { st.playing = !st.playing; showPlay(); });
showPlay();
$("[data-fps]").addEventListener("input", (e) => { st.fps = Number(e.target.value); $("[data-fps-out]").textContent = st.fps; drawPlanet(); });
$("[data-zoom]").addEventListener("input", (e) => { st.zoom = Number(e.target.value); sizePlanet(); drawPlanet(); });

// ---- export ------------------------------------------------------------------------------------------------------
const pngBytes = async (img) => new Uint8Array(await (await new Promise((ok) => toCanvas(img).toBlob(ok, "image/png"))).arrayBuffer());
function save(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const outName = () => ($("[data-name]").value.trim().replace(/[^\w.-]+/g, "-") || st.o.seed.replace(/[^\w.-]+/g, "-") || "planet");
const busy = (t) => ($("[data-busy]").textContent = t);
const nextPaint = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));
async function texture() {
  const w = Number($("[data-tex]").value);
  if (w === surface.width) return surface;
  busy(`Making the ${w} × ${w / 2} texture…`); await nextPaint();
  return makeSurface({ ...st.o, width: w });
}
function gif() {
  const s = Number($("[data-gif-scale]").value), bg = $("[data-gif-bg]").value;
  return encodeGif(frames.map((f) => scaleImage(f, s)), { delay: Math.max(2, Math.round(100 / st.fps)), background: bg ? hexRgb(bg) : null });
}
function settings() {
  return { tool: "Ignis27 Planet Forge", version: 1, planet: { ...st.o }, sprite: { ...st.s }, fps: st.fps,
    note: "Same settings + seed = the same planet." };
}
$$("[data-save]").forEach((b) => b.addEventListener("click", async () => {
  const name = outName(), what = b.dataset.save;
  try {
    if (what === "texture") { const t = await texture(); save(new Blob([await pngBytes(t)], { type: "image/png" }), `${name}.png`); }
    if (what === "sheet") save(new Blob([await pngBytes(sheet.sheet)], { type: "image/png" }), `${name}-spin.png`);
    if (what === "gif") { busy("Making the GIF…"); await nextPaint(); save(new Blob([gif().bytes], { type: "image/gif" }), `${name}.gif`); }
  } finally { busy(""); }
}));
$("[data-save-zip]").addEventListener("click", async () => {
  const name = outName(), enc = new TextEncoder();
  try {
    const t = await texture();
    busy("Packing the ZIP…"); await nextPaint();
    const o = { ...resolve(st.o), width: t.width, height: t.height };
    const files = [
      { name: `${name}.png`, bytes: await pngBytes(t) },
      { name: `${name}-height.png`, bytes: await pngBytes(heightImage(t)) },
      { name: `${name}-normal.png`, bytes: await pngBytes(normalImage(t)) },
    ];
    const clouds = cloudImage(t);
    if (clouds) files.push({ name: `${name}-clouds.png`, bytes: await pngBytes(clouds) });
    files.push(
      { name: `${name}-spin.png`, bytes: await pngBytes(sheet.sheet) },
      { name: `${name}-spin.json`, bytes: enc.encode(JSON.stringify(sheetJson(sheet, name, st.fps), null, 2)) },
      { name: `${name}.gif`, bytes: gif().bytes },
      { name: `${name}-settings.json`, bytes: enc.encode(JSON.stringify(settings(), null, 2)) },
      { name: `${name}-import-notes.txt`, bytes: enc.encode(importNotes(name, o, sheet, st.fps)) },
    );
    save(makeZip(files), `${name}.zip`);
  } finally { busy(""); }
});

// ---- start -------------------------------------------------------------------------------------------------------
kindDefaults();
showControls();
$("[data-name]").placeholder = "uses the seed";
regen();

// fold the console away to see the planet alone
const fold = $("[data-fold]");
fold.addEventListener("click", () => {
  const open = !document.body.classList.toggle("folded");
  fold.setAttribute("aria-expanded", String(open));
  fold.textContent = open ? "Lens only" : "Open the notes";
  sizePlanet(); drawPlanet();
});

// ---- the atlas: ribbon bookmarks open one leaf at a time; the lens follows the window size --------------------------
for (const r of $$("[data-ribbon]")) r.addEventListener("click", () => {
  for (const x of $$("[data-ribbon]")) x.setAttribute("aria-pressed", String(x === r));
  for (const l of $$("[data-leaf]")) l.hidden = l.dataset.leaf !== r.dataset.ribbon;
});
let resizeTimer = 0;
addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { sizePlanet(); drawPlanet(); }, 120); });
