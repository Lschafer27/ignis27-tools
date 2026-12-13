// Rainlight: the café. The menu board drives the mixer (sounds) and the window (what you see); the radio on the table
// plays its own composed tapes; a cup keeps the focus timer and a notebook keeps tonight's list. One AudioContext
// serves everything, started by your first click or key (browsers need one). MIT licence.
import { SOUNDS, GROUPS, PRESETS, fullMix, encodeMix, decodeMix, presetName, sleepGain, rng } from "./ambience.js";
import { plan, nextSeed, tapeLabel, clock, FORM } from "./music.js";
import { Engine } from "./mixer.js";
import { Deck } from "./deck.js";
import { Scene, VIEWS, TIMES, hourOf, postcard } from "./views.js";

const $ = (s, el = document) => el.querySelector(s);
const STORE = "rainlight.v1";
const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
const keep = {
  mix: typeof saved.mix === "string" ? saved.mix : encodeMix(fullMix(PRESETS[0].mix)),
  view: VIEWS.some((v) => v.id === saved.view) ? saved.view : PRESETS[0].view,
  time: TIMES.some((x) => x.id === saved.time) ? saved.time : "clock",
  volume: Number.isFinite(saved.volume) ? saved.volume : 0.8,
  radio: saved.radio ?? {},
  shelf: Array.isArray(saved.shelf) ? saved.shelf.filter(Number.isInteger).slice(0, 40) : [],
  blends: Array.isArray(saved.blends) ? saved.blends.slice(0, 8) : [],
  todos: Array.isArray(saved.todos) ? saved.todos.slice(0, 40) : [],
  focus: Number.isFinite(saved.focus) ? saved.focus : 25,
  beans: saved.beans?.day === new Date().toDateString() ? saved.beans : { day: new Date().toDateString(), n: 0 },
  still: saved.still ?? matchMedia("(prefers-reduced-motion: reduce)").matches,
};
const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(keep)); } catch { /* private mode: fine */ } };

// A link carries the blend, the view, the time and the tape: #v=street&t=night&m=rain=65,clock=30&tape=274
const link = new URLSearchParams(location.hash.slice(1));
if (link.get("m") !== null) keep.mix = encodeMix(decodeMix(link.get("m")));
if (VIEWS.some((v) => v.id === link.get("v"))) keep.view = link.get("v");
if (TIMES.some((x) => x.id === link.get("t"))) keep.time = link.get("t");

const state = { mix: decodeMix(keep.mix), sleep: { total: 0, started: 0 } };
const rnd = rng((Date.now() % 1e9) >>> 0);
const scene = new Scene($("[data-view]"));
scene.view = keep.view;
scene.still = keep.still;
const engine = new Engine((id) => scene.strike(id), (id) => {
  $("[data-brewing]").textContent = id ? `Brewing: ${SOUNDS.find((s) => s.id === id)?.label.toLowerCase()}…` : "";
});
engine.setVolume(keep.volume);
const recent = [];
const deck = new Deck({ onEnd: () => loadTape(nextSeed(rnd, recent), true) });

// ---- audio: one context for the whole café, opened by the first click or key ----

let ctx = null, sleepNode = null;
function wake() {
  if (ctx) { void ctx.resume(); return; }
  ctx = new AudioContext();
  sleepNode = ctx.createGain();
  sleepNode.connect(ctx.destination);
  deck.attach(ctx, sleepNode);
  if (!keep.hushed) engine.start(ctx, sleepNode);
  $("[data-wake]").hidden = true;
}
for (const ev of ["pointerdown", "keydown"]) document.addEventListener(ev, wake, { capture: true });

// ---- the menu board: sounds ----

const rows = {};
for (const group of GROUPS) {
  const h = document.createElement("h3");
  h.textContent = group;
  $("[data-menu]").append(h);
  for (const s of SOUNDS.filter((x) => x.group === group)) {
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = `<button class="name" title="${s.hint}. Click to turn on or off."></button><input type="range" min="0" max="100" aria-label="${s.label}"><output></output>`;
    $(".name", row).textContent = s.label;
    let last = 0.5;
    $("input", row).addEventListener("input", (e) => setLevel(s.id, e.target.value / 100));
    $(".name", row).addEventListener("click", () => { const v = state.mix[s.id]; if (v > 0) { last = v; setLevel(s.id, 0); } else setLevel(s.id, last || 0.5); });
    $("[data-menu]").append(row);
    rows[s.id] = row;
  }
}

function setLevel(id, v, quiet = false) {
  v = Math.max(0, Math.min(1, Math.round(v * 100) / 100));
  state.mix[id] = v;
  engine.set(id, v);
  if (!quiet) afterChange();
}

function afterChange() {
  for (const s of SOUNDS) {
    const v = state.mix[s.id], row = rows[s.id];
    $("input", row).value = Math.round(v * 100);
    $("output", row).textContent = v > 0 ? `${Math.round(v * 100)}%` : "";
    row.classList.toggle("off", v === 0);
  }
  scene.set(state.mix);
  $("[data-cat]").classList.toggle("on", state.mix.purr > 0 && scene.view !== "rooftops");
  keep.mix = encodeMix(state.mix);
  const code = keep.mix;
  document.querySelectorAll(".special").forEach((b) => b.classList.toggle("on", b.dataset.code === code && (!b.dataset.view || b.dataset.view === keep.view)));
  persist(); updateLink();
}

function applyMix(m) {
  for (const s of SOUNDS) setLevel(s.id, m[s.id] ?? 0, true);
  afterChange();
}

// ---- specials and kept blends ----

const describe = (m) => SOUNDS.filter((s) => m[s.id] > 0).sort((a, b) => m[b.id] - m[a.id]).slice(0, 3).map((s) => s.label.toLowerCase()).join(", ");

function renderSpecials() {
  const box = $("[data-specials]");
  box.replaceChildren();
  const add = (name, mix, { view, time, note, remove }) => {
    const b = document.createElement("button");
    b.className = "special";
    b.dataset.code = encodeMix(mix);
    if (view) b.dataset.view = view;
    b.innerHTML = "<span></span><small></small>";
    b.firstChild.textContent = name;
    b.lastChild.textContent = note;
    b.addEventListener("click", (e) => {
      if (e.target.closest(".x")) return;
      applyMix(mix);
      if (view) setView(view);
      if (time) setTime(time);
    });
    if (remove) {
      const x = document.createElement("span");
      x.className = "x"; x.textContent = "×"; x.title = "Rub it off the board"; x.setAttribute("role", "button");
      x.addEventListener("click", remove);
      b.append(x);
    }
    box.append(b);
  };
  for (const p of PRESETS) add(p.name, fullMix(p.mix), { view: p.view, time: p.time, note: describe(fullMix(p.mix)) });
  keep.blends.forEach((m, i) => add(m.name, decodeMix(m.code), { view: m.view, time: m.time, note: "House blend", remove: () => { keep.blends.splice(i, 1); persist(); renderSpecials(); afterChange(); } }));
}

$("[data-keep-blend]").addEventListener("click", () => {
  const code = encodeMix(state.mix);
  if (!code) return brew("Turn some sounds up first.");
  const name = (prompt("Name this blend:", describe(state.mix)) || "").trim().slice(0, 32);
  if (!name) return;
  keep.blends = [{ name, code, view: keep.view, time: keep.time }, ...keep.blends.filter((m) => m.code !== code)].slice(0, 8);
  persist(); renderSpecials(); afterChange();
  brew(`“${name}” is on the board.`);
});

const hush = $("[data-hush]");
function setHushed(on) {
  keep.hushed = on; persist();
  hush.setAttribute("aria-pressed", String(on));
  hush.textContent = on ? "Sounds on" : "Hush";
  if (!ctx) return;
  if (on) engine.pause(); else engine.start(ctx, sleepNode);
}
hush.addEventListener("click", () => setHushed(!keep.hushed));

let brewTimer = 0;
function brew(text) {
  const el = $("[data-brewing]");
  el.textContent = text;
  clearTimeout(brewTimer);
  brewTimer = setTimeout(() => { if (el.textContent === text) el.textContent = ""; }, 2600);
}

const vol = $("[data-volume]");
vol.value = Math.round(keep.volume * 100);
vol.addEventListener("input", () => { keep.volume = vol.value / 100; engine.setVolume(keep.volume); persist(); });

// ---- the window: views and time of day ----

const nowHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
function setView(id) {
  keep.view = id; scene.view = id;
  const v = VIEWS.find((x) => x.id === id);
  $("[data-view-name]").textContent = v.name;
  $("[data-view-blurb]").textContent = v.blurb;
  document.querySelectorAll(".postcard").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.view === id)));
  afterChange();
}
function setTime(id) {
  keep.time = id;
  document.querySelectorAll("[data-times] button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.time === id)));
  paintPostcards();
  persist(); updateLink();
}
const cards = $("[data-views]");
for (const v of VIEWS) {
  const b = document.createElement("button");
  b.className = "postcard"; b.dataset.view = v.id; b.setAttribute("role", "radio"); b.title = `${v.name}: ${v.blurb}`;
  b.style.setProperty("--tilt", `${((VIEWS.indexOf(v) * 37) % 5) - 2}deg`);
  b.innerHTML = `<canvas width="184" height="100"></canvas><span></span>`;
  $("span", b).textContent = v.name;
  b.addEventListener("click", () => setView(v.id));
  cards.append(b);
}
function paintPostcards() {
  const h = hourOf(keep.time, nowHour());
  document.querySelectorAll(".postcard").forEach((b) => postcard($("canvas", b), b.dataset.view, h));
}
for (const x of TIMES) {
  const b = document.createElement("button");
  b.dataset.time = x.id; b.textContent = x.label; b.setAttribute("role", "radio");
  b.addEventListener("click", () => setTime(x.id));
  $("[data-times]").append(b);
}
const still = $("[data-still]");
still.checked = keep.still;
const applyStill = () => { scene.still = keep.still; document.body.classList.toggle("still-on", keep.still); };
still.addEventListener("change", () => { keep.still = still.checked; applyStill(); persist(); });
applyStill();

// ---- the radio ----

const fromLink = Number(link.get("tape"));
let seed = Number.isInteger(fromLink) && fromLink >= 1 && fromLink <= 9999 ? fromLink : nextSeed(rnd);
let info = plan(seed);
const pct = (v) => `${Math.round(v * 100)}%`;
const KNOBS = [
  { id: "tempo", label: "Tempo", min: -12, max: 12, step: 1, fmt: (v) => (v === 0 ? "as is" : `${v > 0 ? "+" : ""}${v}`), def: 0 },
  { id: "warmth", label: "Warm", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.55 },
  { id: "wobble", label: "Wobble", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.4 },
  { id: "hiss", label: "Hiss", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.35 },
  { id: "volume", label: "Volume", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.7 },
];
for (const k of KNOBS) {
  const cell = document.createElement("div");
  cell.className = "knob-cell";
  cell.innerHTML = `<div class="knob" role="slider" tabindex="0" aria-label="Radio ${k.label.toLowerCase()}" aria-valuemin="${k.min}" aria-valuemax="${k.max}" title="Drag up or down, or scroll. Double-click resets."></div><span class="knob-label">${k.label}</span><span class="knob-val"></span>`;
  $("[data-knobs]").append(cell);
  const knob = $(".knob", cell);
  const show = (v) => {
    knob.style.setProperty("--v", (v - k.min) / (k.max - k.min));
    knob.setAttribute("aria-valuenow", v); knob.setAttribute("aria-valuetext", k.fmt(v));
    $(".knob-val", cell).textContent = k.fmt(v);
  };
  const set = (v) => {
    v = Math.round(Math.max(k.min, Math.min(k.max, Math.round(v / k.step) * k.step)) * 100) / 100;
    keep.radio[k.id] = v; persist();
    deck.set(k.id, v); show(v);
    if (k.id === "tempo") showTape();
  };
  const range = k.max - k.min;
  knob.addEventListener("pointerdown", (e) => {
    knob.setPointerCapture(e.pointerId);
    const y0 = e.clientY, v0 = keep.radio[k.id];
    const move = (ev) => set(v0 + ((y0 - ev.clientY) / 140) * range);
    const up = () => { knob.removeEventListener("pointermove", move); knob.removeEventListener("pointerup", up); knob.removeEventListener("pointercancel", up); };
    knob.addEventListener("pointermove", move); knob.addEventListener("pointerup", up); knob.addEventListener("pointercancel", up);
  });
  knob.addEventListener("wheel", (e) => { e.preventDefault(); set(keep.radio[k.id] - Math.sign(e.deltaY) * k.step); }, { passive: false });
  knob.addEventListener("keydown", (e) => {
    const v = keep.radio[k.id];
    const next = { ArrowUp: v + k.step, ArrowRight: v + k.step, ArrowDown: v - k.step, ArrowLeft: v - k.step, Home: k.min, End: k.max }[e.key];
    if (next === undefined) return;
    e.preventDefault(); e.stopPropagation(); set(next);
  });
  knob.addEventListener("dblclick", () => set(k.def));
  keep.radio[k.id] = Number.isFinite(keep.radio[k.id]) ? keep.radio[k.id] : k.def;
  deck.settings[k.id] = keep.radio[k.id];
  show(keep.radio[k.id]);
}

function showTape() {
  const bpm = info.bpm + (keep.radio.tempo || 0);
  $("[data-title]").textContent = info.title;
  $("[data-meta]").textContent = `${tapeLabel(seed)} · ${info.keyName} · ${bpm} bpm`;
  $("[data-side]").textContent = seed % 2 ? "A" : "B";
  $("[data-keep]").setAttribute("aria-pressed", String(keep.shelf.includes(seed)));
  renderShelf(); updateLink();
}

function loadTape(s, play) {
  seed = s; info = plan(seed);
  recent.push(seed);
  if (recent.length > 12) recent.shift();
  if (deck.ctx) deck.load(seed);
  showTape();
  if (play) startMusic();
}
function startMusic() {
  wake();
  if (!deck.track) deck.load(seed);
  deck.play();
  setPlaying(true);
}
function stopMusic() { deck.pause(); setPlaying(false); }
function setPlaying(on) {
  const b = $("[data-play]");
  b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", on ? "Pause" : "Play");
  $("[data-play-icon]").innerHTML = on ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/>' : '<path d="M7 5v14l12-7z" fill="currentColor"/>';
}
$("[data-play]").addEventListener("click", () => (deck.playing ? stopMusic() : startMusic()));
$("[data-next]").addEventListener("click", () => loadTape(nextSeed(rnd, recent), true));
$("[data-restart]").addEventListener("click", () => { wake(); const was = deck.playing; deck.load(seed); if (was) deck.play(); });
$("[data-keep]").addEventListener("click", () => {
  keep.shelf = keep.shelf.includes(seed) ? keep.shelf.filter((x) => x !== seed) : [seed, ...keep.shelf].slice(0, 40);
  persist(); showTape();
});
const shelf = $("[data-shelf]");
function renderShelf() {
  shelf.replaceChildren(new Option(keep.shelf.length ? `Your shelf (${keep.shelf.length})` : "Your shelf: ♥ keeps a tape", ""));
  for (const s of keep.shelf) shelf.append(new Option(`${plan(s).title} · ${tapeLabel(s)}`, String(s)));
  shelf.value = "";
}
shelf.addEventListener("change", () => { const n = Number(shelf.value); if (n) loadTape(n, true); });

document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, select, textarea, .knob, button")) return;
  if (e.key === " ") { e.preventDefault(); deck.playing ? stopMusic() : startMusic(); }
  if (e.key === "ArrowRight") $("[data-next]").click();
  if (e.key === "ArrowLeft") $("[data-restart]").click();
});

// ---- the focus timer (in the cup) ----

const MODES = { focus: { label: "Focus" }, short: { label: "Break", min: 5 }, long: { label: "Long break", min: 15 } };
const timer = { mode: "focus", left: keep.focus * 60, running: false, endAt: 0 };
const minutesOf = (mode) => (mode === "focus" ? keep.focus : MODES[mode].min);
$("[data-focus-len]").value = String(keep.focus);
$("[data-focus-len]").addEventListener("change", (e) => { keep.focus = Number(e.target.value); persist(); if (timer.mode === "focus" && !timer.running) setMode("focus"); });
function setMode(mode) {
  timer.mode = mode; timer.running = false; timer.left = minutesOf(mode) * 60;
  document.querySelectorAll("[data-modes] button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.mode === mode)));
  showTimer();
}
document.querySelectorAll("[data-modes] button").forEach((b) => { b.setAttribute("role", "radio"); b.addEventListener("click", () => setMode(b.dataset.mode)); });
$("[data-timer-go]").addEventListener("click", () => {
  if (timer.running) { timer.left = Math.max(0, (timer.endAt - Date.now()) / 1000); timer.running = false; }
  else { if (timer.left <= 0) timer.left = minutesOf(timer.mode) * 60; timer.endAt = Date.now() + timer.left * 1000; timer.running = true; }
  showTimer();
});
$("[data-timer-reset]").addEventListener("click", () => setMode(timer.mode));
function showTimer() {
  const left = timer.running ? Math.max(0, (timer.endAt - Date.now()) / 1000) : timer.left, total = minutesOf(timer.mode) * 60;
  const m = Math.floor(Math.ceil(left) / 60), s = Math.ceil(left) % 60;
  $("[data-timer-time]").textContent = `${m}:${String(s).padStart(2, "0")}`;
  $("[data-timer-what]").textContent = timer.running ? (timer.mode === "focus" ? "Focusing. The café will keep quiet company." : "A break. Stretch, sip, look out of the window.") : MODES[timer.mode].label;
  $("[data-timer-go]").textContent = timer.running ? "Pause" : left < total && left > 0 ? "Carry on" : "Start";
  $("[data-dial]").setAttribute("stroke-dasharray", `${(100 * left) / total} 100`);
  $("[data-beans]").textContent = keep.beans.n ? "●".repeat(Math.min(12, keep.beans.n)) + (keep.beans.n > 12 ? ` ${keep.beans.n}` : "") : "";
}
function timerDone() {
  timer.running = false;
  bell();
  if (timer.mode === "focus") {
    if (keep.beans.day !== new Date().toDateString()) keep.beans = { day: new Date().toDateString(), n: 0 };
    keep.beans.n++; persist();
    setMode(keep.beans.n % 4 === 0 ? "long" : "short");
  } else setMode("focus");
  brew(timer.mode === "focus" ? "Break's over: back to it when you're ready." : "Focus done. Time for a break.");
}
/** A soft two-note bell when the timer finishes. */
function bell() {
  if (!ctx) return;
  const now = ctx.currentTime;
  [[880, 0], [1318.5, 0.35]].forEach(([f, at]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f; o.connect(g).connect(ctx.destination);
    g.gain.setValueAtTime(0, now + at); g.gain.linearRampToValueAtTime(0.18, now + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + at + 2.2);
    o.start(now + at); o.stop(now + at + 2.3);
  });
}

// ---- tonight's list ----

function renderTodos() {
  const ul = $("[data-todos]");
  ul.replaceChildren(...keep.todos.map((t, i) => {
    const li = document.createElement("li");
    li.className = t.done ? "done" : "";
    li.innerHTML = `<input type="checkbox" aria-label="Done"><span></span><button class="x" title="Rub it out" aria-label="Remove">×</button>`;
    $("span", li).textContent = t.text;
    $("input", li).checked = !!t.done;
    $("input", li).addEventListener("change", (e) => { t.done = e.target.checked; persist(); renderTodos(); });
    $(".x", li).addEventListener("click", () => { keep.todos.splice(i, 1); persist(); renderTodos(); });
    return li;
  }));
  $("[data-todo-clear]").hidden = !keep.todos.some((t) => t.done);
}
$("[data-todo-form]").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("[data-todo-input]"), text = input.value.trim();
  if (!text) return;
  keep.todos.push({ text, done: false });
  keep.todos = keep.todos.slice(-40);
  input.value = ""; persist(); renderTodos();
});
$("[data-todo-clear]").addEventListener("click", () => { keep.todos = keep.todos.filter((t) => !t.done); persist(); renderTodos(); });

// ---- link, sleep timer ----

function updateLink() {
  const p = new URLSearchParams({ v: keep.view, t: keep.time, m: keep.mix, tape: String(seed) });
  history.replaceState(null, "", `#${p.toString().replace(/%3D/g, "=").replace(/%2C/g, ",")}`);
}
$("[data-copy-link]").addEventListener("click", async () => {
  updateLink();
  try { await navigator.clipboard.writeText(location.href); brew("Link copied: it opens this café, this view and this tape."); }
  catch { prompt("Copy this link:", location.href); }
});
$("[data-sleep]").addEventListener("change", (e) => {
  state.sleep.total = Number(e.target.value) * 60;
  state.sleep.started = performance.now();
  wake();
  if (sleepNode) sleepNode.gain.setTargetAtTime(1, ctx.currentTime, 0.2);
  $("[data-sleep-left]").textContent = "";
});

// ---- the loop: window, sill clock, reels, timer, sleep ----

new ResizeObserver(() => scene.resize()).observe($("[data-view]"));
scene.resize();
const reelL = $("[data-reel-l]"), reelR = $("[data-reel-r]"), tapeL = $("[data-tape-l]"), tapeR = $("[data-tape-r]");
const PART_NAMES = { intro: "Intro", a: "Groove", b: "Melody", break: "Break", outro: "Outro" };
const partOf = (beat) => { let b = 0; for (const f of FORM) { if (beat < (b + f.bars) * 4) return f.part; b += f.bars; } return "outro"; };
let prev = performance.now(), angle = 0, lastHour = -1;

function tick(now) {
  const dt = Math.min(0.1, (now - prev) / 1000);
  prev = now;
  const d = new Date(), hourNow = d.getHours() + d.getMinutes() / 60;
  scene.frame(now / 1000, dt, hourOf(keep.time, hourNow));
  if (keep.time === "clock" && Math.floor(hourNow * 4) !== lastHour) { lastHour = Math.floor(hourNow * 4); paintPostcards(); }

  const sec = d.getSeconds(), min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
  $("[data-hh]").setAttribute("transform", `rotate(${hr * 30} 20 20)`);
  $("[data-mh]").setAttribute("transform", `rotate(${min * 6} 20 20)`);
  $("[data-sh]").setAttribute("transform", `rotate(${sec * 6} 20 20)`);
  $("[data-tail]").setAttribute("transform", keep.still ? "" : `rotate(${Math.sin(now / 1400) * 8} 106 56)`);

  const pos = deck.position(), progress = deck.track ? Math.min(1, pos.beat / deck.track.beats) : 0;
  tapeL.setAttribute("r", (15 + 19 * Math.sqrt(1 - progress)).toFixed(1));
  tapeR.setAttribute("r", (15 + 19 * Math.sqrt(progress)).toFixed(1));
  if (deck.playing && !keep.still) angle = (angle + dt * 120) % 360;
  reelL.setAttribute("transform", `rotate(${angle} 140 117)`);
  reelR.setAttribute("transform", `rotate(${angle} 260 117)`);
  const bpm = info.bpm + (keep.radio.tempo || 0);
  $("[data-counter]").textContent = clock(deck.track ? (pos.beat * 60) / deck.bpm : 0);
  $("[data-length]").textContent = clock((FORM.reduce((s, f) => s + f.bars, 0) * 4 * 60) / bpm);
  $("[data-part]").textContent = deck.playing ? PART_NAMES[partOf(pos.beat)] : deck.track ? "Paused" : "Press play";

  if (timer.running) { if (Date.now() >= timer.endAt) timerDone(); else showTimer(); }

  if (state.sleep.total && ctx) {
    const elapsed = (now - state.sleep.started) / 1000, left = state.sleep.total - elapsed;
    sleepNode.gain.setTargetAtTime(sleepGain(elapsed, state.sleep.total), ctx.currentTime, 0.4);
    $("[data-sleep-left]").textContent = left > 0 ? `Fading out in ${Math.ceil(left / 60)} min` : "";
    if (left <= 0) {
      stopMusic(); setHushed(true);
      sleepNode.gain.setTargetAtTime(1, ctx.currentTime, 0.2);
      state.sleep.total = 0; $("[data-sleep]").value = "0";
      $("[data-sleep-left]").textContent = "Goodnight.";
    }
  }
  requestAnimationFrame(tick);
}

// ---- open the café ----

renderSpecials();
setView(keep.view);
setTime(keep.time);
applyMix(state.mix);
if (keep.hushed) { hush.setAttribute("aria-pressed", "true"); hush.textContent = "Sounds on"; }
showTape();
setMode("focus");
renderTodos();
requestAnimationFrame(tick);
