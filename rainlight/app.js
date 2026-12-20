// Rainlight: a scene fills the screen; a dock opens one panel at a time (scenes, sounds, the radio, the focus timer,
// the to-do list). The sounds and the radio share one AudioContext, opened by your first click or key (browsers need
// one). The pictures come from scenes/ when the site provides them (manifest.json), else the drawn views stand in.
// MIT licence (the code; see scenes.js about the pictures).
import { SOUNDS, GROUPS, PRESETS, fullMix, encodeMix, decodeMix, sleepGain, rng } from "./ambience.js";
import { plan, nextSeed, tapeLabel, clock, FORM } from "./music.js";
import { Engine } from "./mixer.js";
import { Deck } from "./deck.js";
import { Scene, VIEWS, TIMES, hourOf, postcard } from "./views.js";
import { SCENES, SCENE_GROUPS, TIMES_OF_DAY, timeOfDay, sceneFiles, sceneById } from "./scenes.js";
import { Glass } from "./glass.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const STORE = "rainlight.v2";
const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
const LENGTHS = [{ name: "25 / 5", focus: 25, short: 5, long: 15 }, { name: "50 / 10", focus: 50, short: 10, long: 20 }, { name: "15 / 3", focus: 15, short: 3, long: 10 }, { name: "90 / 15", focus: 90, short: 15, long: 30 }];
const keep = {
  scene: typeof saved.scene === "string" ? saved.scene : "",
  time: ["clock", ...TIMES_OF_DAY, ...TIMES.map((t) => t.id)].includes(saved.time) ? saved.time : "clock",
  glass: [0, 1, 2].includes(saved.glass) ? saved.glass : null,
  mix: typeof saved.mix === "string" ? saved.mix : "",
  keepSounds: !!saved.keepSounds,
  volume: Number.isFinite(saved.volume) ? saved.volume : 0.8,
  hushed: !!saved.hushed,
  radio: saved.radio ?? {},
  shelf: Array.isArray(saved.shelf) ? saved.shelf.filter(Number.isInteger).slice(0, 40) : [],
  blends: Array.isArray(saved.blends) ? saved.blends.filter((b) => b && typeof b.code === "string").slice(0, 9) : [],
  todos: Array.isArray(saved.todos) ? saved.todos.slice(0, 40) : [],
  lengths: Number.isInteger(saved.lengths) && LENGTHS[saved.lengths] ? saved.lengths : 0,
  beans: saved.beans?.day === new Date().toDateString() ? saved.beans : { day: new Date().toDateString(), n: 0 },
  still: saved.still ?? matchMedia("(prefers-reduced-motion: reduce)").matches,
  soundTab: typeof saved.soundTab === "string" ? saved.soundTab : "Playing",
};
const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(keep)); } catch { /* private mode: fine */ } };

// A link carries the scene, the time, the sounds and the tape: #s=window_seat&m=rain=55,murmur=18&tape=274
const link = new URLSearchParams(location.hash.slice(1));
if (link.get("m") !== null) { keep.mix = encodeMix(decodeMix(link.get("m"))); keep.keepSounds = true; }
if (link.get("s")) keep.scene = link.get("s");
if (link.get("t")) keep.time = link.get("t");

const state = { mix: fullMix(), sleep: { total: 0, started: 0 }, photos: false, list: [], groups: [] };
const rnd = rng((Date.now() % 1e9) >>> 0);
const drawn = new Scene($("[data-drawn]"));
const glass = new Glass($("[data-glass]"));
const engine = new Engine((id) => { if (!state.photos) drawn.strike(id); }, (id) => {
  if (id) toast(`Preparing ${SOUNDS.find((s) => s.id === id)?.label.toLowerCase()}…`, 0); else toast("", 0);
});
engine.setVolume(keep.volume);
const recent = [];
const deck = new Deck({ onEnd: () => loadTape(nextSeed(rnd, recent), true) });

// ---- audio: one context, opened by the first click or key ----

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

let toastTimer = 0;
function toast(text, ms = 2600) {
  const t = $("[data-toast]");
  clearTimeout(toastTimer);
  if (!text) { t.classList.remove("on"); return; }
  t.textContent = text; t.classList.add("on");
  if (ms) toastTimer = setTimeout(() => t.classList.remove("on"), ms);
}

const fillRange = (input) => input.style.setProperty("--fill", `${((input.value - input.min) / (input.max - input.min)) * 100}%`);

// ---- panels and the dock ----

let openPanel = "";
function open(name) {
  openPanel = openPanel === name ? "" : name;
  for (const p of $$("[data-panel]")) p.hidden = p.dataset.panel !== openPanel;
  for (const b of $$("[data-open]")) b.setAttribute("aria-expanded", String(b.dataset.open === openPanel));
  if (openPanel === "scenes") $("[data-scene-cards] [aria-checked='true']")?.scrollIntoView({ block: "nearest" });
  if (openPanel === "sounds") renderSounds();
  poke();
}
for (const b of $$("[data-open]")) b.addEventListener("click", () => open(b.dataset.open));
$("[data-stage]").addEventListener("click", () => openPanel && open(openPanel));

// the controls fade after a while without the mouse (never while a panel is open)
let idleTimer = 0;
function poke() {
  document.body.classList.remove("idle");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (!openPanel && !$("[data-ui]").matches(":hover")) document.body.classList.add("idle"); }, 5000);
}
for (const ev of ["pointermove", "pointerdown", "keydown", "wheel"]) document.addEventListener(ev, () => { poke(); if (ev !== "keydown") document.body.classList.remove("hide-ui"); }, { passive: true });
$("[data-hide-ui]").addEventListener("click", (e) => { e.stopPropagation(); if (openPanel) open(openPanel); setTimeout(() => document.body.classList.add("hide-ui"), 50); });
$("[data-fullscreen]").addEventListener("click", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()));

// ---- scenes ----

let sceneTab = "";
const current = () => state.list.find((s) => s.id === keep.scene) ?? state.list[0];
const timeNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
/** day / dusk / night for a photo scene with three pictures; the hour for a drawn one. */
const photoTime = () => (TIMES_OF_DAY.includes(keep.time) ? keep.time : timeOfDay(timeNow()));
const drawnHour = () => hourOf(TIMES.some((t) => t.id === keep.time) ? keep.time : "clock", timeNow());

function sceneList(photos, have) {
  const own = SCENES.filter((s) => s.own);   // the Cosy Rooms ship with the code, so every copy has them
  if (photos) return SCENES.filter((s) => s.own || have.includes(s.id));
  // no licensed pictures here (the code on its own, or the offline copy): the Cosy Rooms + the drawn views
  return own.concat(VIEWS.map((v) => {
    const p = PRESETS.find((x) => x.view === v.id);
    return { id: v.id, name: v.name, group: "Drawn", tint: "#e8a65a", blurb: v.blurb, drawn: true, mix: p ? p.mix : { rain: 0.5 }, glass: 0 };
  }));
}

const layers = $$("[data-layer]");
let front = 0, swapTimer = 0;
function showScene(s) {
  document.documentElement.style.setProperty("--accent", s.tint);
  $("[data-scene-name]").textContent = s.name;
  $("[data-scene-blurb]").textContent = s.blurb;
  $("[data-drawn]").hidden = !s.drawn;
  $("[data-times]").hidden = !(s.drawn || s.times);
  renderTimes(s);
  if (s.drawn) {
    drawn.view = s.id; drawn.set(state.mix); drawn.resize();
    layers.forEach((l) => l.classList.remove("on"));
    return;
  }
  const files = sceneFiles(s, photoTime());
  const old = layers[front], next = layers[(front = 1 - front)];
  const img = $("img", next), video = $("video", next);
  next.classList.toggle("pixel", !!s.pixel);
  next.classList.toggle("drift", !s.video && !s.pixel);   // pixel art crawls when it drifts, so it stays put
  video.classList.remove("ready");
  video.removeAttribute("src"); video.load();
  const reveal = () => { next.classList.add("on"); old.classList.remove("on"); };
  if (img.getAttribute("src") === files.still && img.complete) reveal();
  else { img.onload = reveal; img.onerror = reveal; img.src = files.still; }
  if (s.video) {
    video.src = files.video;
    video.oncanplay = () => { if (!keep.still) video.play().catch(() => {}); };
    video.onplaying = () => video.classList.add("ready");
    video.load();
  }
  clearTimeout(swapTimer);
  swapTimer = setTimeout(() => { const v = $("video", old); v.pause(); v.removeAttribute("src"); v.load(); v.classList.remove("ready"); }, 1500);
}

function pickScene(id, { sounds = !keep.keepSounds } = {}) {
  const s = state.list.find((x) => x.id === id) ?? state.list[0];
  keep.scene = s.id;
  if (sounds) applyMix(fullMix(s.mix));
  setGlass(s.glass ?? 0, false);
  showScene(s);
  for (const c of $$(".card")) c.setAttribute("aria-checked", String(c.dataset.id === s.id));
  persist(); updateLink();
}

function renderSceneTabs() {
  const tabs = $("[data-scene-tabs]");
  tabs.replaceChildren(...state.groups.map((g) => {
    const b = el("button", "", g);
    b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(g === sceneTab));
    b.addEventListener("click", () => { sceneTab = g; renderSceneTabs(); renderCards(); });
    return b;
  }));
  tabs.hidden = state.groups.length < 2;
}
function renderCards() {
  const box = $("[data-scene-cards]");
  box.replaceChildren(...state.list.filter((s) => s.group === sceneTab).map((s) => {
    const b = el("button", "card");
    b.dataset.id = s.id; b.title = s.blurb; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(s.id === keep.scene));
    if (s.drawn) { const c = el("canvas"); c.width = 320; c.height = 180; postcard(c, s.id, drawnHour()); b.append(c); }
    else { const i = el("img"); i.loading = "lazy"; i.alt = ""; i.src = sceneFiles(s, photoTime()).thumb; b.append(i); }
    b.append(el("span", "", s.name));
    if (s.video) b.append(el("i", "moving", "moving"));
    b.addEventListener("click", () => pickScene(s.id));
    return b;
  }));
}
function renderTimes(s) {
  const seg = $("[data-times]");
  const opts = s.drawn ? TIMES.map((t) => [t.id, t.label]) : [["clock", "My clock"], ...TIMES_OF_DAY.map((t) => [t, t[0].toUpperCase() + t.slice(1)])];
  const on = opts.some(([id]) => id === keep.time) ? keep.time : "clock";
  seg.replaceChildren(...opts.map(([id, label]) => {
    const b = el("button", "", label);
    b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(id === on));
    b.addEventListener("click", () => { keep.time = id; persist(); updateLink(); showScene(current()); renderCards(); });
    return b;
  }));
}

const GLASS = ["Off", "Light", "Heavy"];
function setGlass(level, save = true) {
  glass.level = level;
  for (const b of $$("[data-glass-level] button")) b.setAttribute("aria-checked", String(Number(b.dataset.level) === level));
  if (save) { keep.glass = level; persist(); }
}
$("[data-glass-level]").replaceChildren(...GLASS.map((name, i) => {
  const b = el("button", "", name);
  b.dataset.level = i; b.setAttribute("role", "radio");
  b.addEventListener("click", () => setGlass(i));
  return b;
}));
const keepSounds = $("[data-keep-sounds]");
keepSounds.checked = keep.keepSounds;
keepSounds.addEventListener("change", () => { keep.keepSounds = keepSounds.checked; persist(); });
const still = $("[data-still]");
still.checked = keep.still;
function applyStill() {
  document.body.classList.toggle("still", keep.still);
  drawn.still = keep.still; glass.still = keep.still;
  for (const v of $$("[data-layer] video")) { if (keep.still) v.pause(); else if (v.getAttribute("src")) v.play().catch(() => {}); }
}
still.addEventListener("change", () => { keep.still = still.checked; persist(); applyStill(); });
document.addEventListener("visibilitychange", () => {
  for (const v of $$("[data-layer].on video")) { if (document.hidden) v.pause(); else if (!keep.still && v.getAttribute("src")) v.play().catch(() => {}); }
});

// ---- sounds ----

const rows = {};
for (const s of SOUNDS) {
  const row = el("div", "row");
  row.innerHTML = `<button class="dot" aria-label="Turn ${s.label.toLowerCase()} on or off"></button><span class="name"></span><input type="range" min="0" max="100" aria-label="${s.label}"><output></output>`;
  $(".name", row).textContent = s.label; row.title = s.hint;
  let last = 0.5;
  $("input", row).addEventListener("input", (e) => { setLevel(s.id, e.target.value / 100); });
  $(".dot", row).addEventListener("click", () => { const v = state.mix[s.id]; if (v > 0) { last = v; setLevel(s.id, 0); } else setLevel(s.id, last || 0.5); });
  rows[s.id] = row;
}

function setLevel(id, v, quiet = false) {
  v = Math.max(0, Math.min(1, Math.round(v * 100) / 100));
  state.mix[id] = v;
  engine.set(id, v);
  if (!quiet) afterChange();
}
function applyMix(m) { for (const s of SOUNDS) setLevel(s.id, m[s.id] ?? 0, true); if (keep.soundTab === "Playing") renderSounds(); else afterChange(); }

function afterChange() {
  for (const s of SOUNDS) {
    const v = state.mix[s.id], row = rows[s.id], input = $("input", row);
    input.value = Math.round(v * 100); fillRange(input);
    $("output", row).textContent = v > 0 ? `${Math.round(v * 100)}` : "";
    row.classList.toggle("on", v > 0);
  }
  if (current()?.drawn) drawn.set(state.mix);
  keep.mix = encodeMix(state.mix);
  const n = SOUNDS.filter((s) => state.mix[s.id] > 0).length;
  $("[data-sound-count]").textContent = n ? String(n) : "";
  for (const b of $$(".blend")) b.classList.toggle("on", b.dataset.code === keep.mix);
  for (const b of $$("[data-sound-tabs] button")) { const sm = $("small", b); if (sm) sm.textContent = n ? String(n) : ""; }
  persist(); updateLink();
}

const describe = (m) => SOUNDS.filter((s) => m[s.id] > 0).sort((a, b) => m[b.id] - m[a.id]).slice(0, 3).map((s) => s.label.toLowerCase()).join(", ");
const SOUND_TABS = ["Playing", ...GROUPS, "Blends"];
function renderSounds() {
  if (!SOUND_TABS.includes(keep.soundTab)) keep.soundTab = "Playing";
  $("[data-sound-tabs]").replaceChildren(...SOUND_TABS.map((t) => {
    const b = el("button", "", t);
    b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(t === keep.soundTab));
    if (t === "Playing") b.append(el("small"));
    b.addEventListener("click", () => { keep.soundTab = t; persist(); renderSounds(); });
    return b;
  }));
  const box = $("[data-sound-rows]");
  if (keep.soundTab === "Blends") {
    const grid = el("div", "blends");
    const add = (name, code, note, remove) => {
      const b = el("button", "blend");
      b.dataset.code = code;
      b.append(el("b", "", name), el("small", "", note));
      b.addEventListener("click", (e) => { if (!e.target.closest(".x")) applyMix(decodeMix(code)); });
      if (remove) { const x = el("span", "x", "×"); x.title = "Remove"; x.setAttribute("role", "button"); x.addEventListener("click", remove); b.append(x); }
      grid.append(b);
    };
    for (const p of PRESETS) { const m = fullMix(p.mix); add(p.name, encodeMix(m), describe(m)); }
    keep.blends.forEach((m, i) => add(m.name, m.code, "Your blend", () => { keep.blends.splice(i, 1); persist(); renderSounds(); }));
    box.replaceChildren(grid);
  } else {
    const list = keep.soundTab === "Playing" ? SOUNDS.filter((s) => state.mix[s.id] > 0) : SOUNDS.filter((s) => s.group === keep.soundTab);
    box.replaceChildren(...(list.length ? list.map((s) => rows[s.id]) : [el("p", "empty", "Nothing playing. Pick a tab above and turn something up, or try a blend.")]));
  }
  afterChange();
}

$("[data-save-blend]").addEventListener("click", () => {
  const code = encodeMix(state.mix);
  if (!code) return toast("Turn some sounds up first.");
  const name = (prompt("Name this blend:", describe(state.mix)) || "").trim().slice(0, 32);
  if (!name) return;
  keep.blends = [{ name, code }, ...keep.blends.filter((m) => m.code !== code)].slice(0, 9);
  keep.soundTab = "Blends"; persist(); renderSounds();
  toast(`Saved “${name}”.`);
});

const hush = $("[data-hush]");
function setHushed(on) {
  keep.hushed = on; persist();
  hush.setAttribute("aria-pressed", String(on));
  hush.textContent = on ? "Resume sounds" : "Pause sounds";
  if (!ctx) return;
  if (on) engine.pause(); else engine.start(ctx, sleepNode);
}
hush.addEventListener("click", () => setHushed(!keep.hushed));

const vol = $("[data-volume]");
vol.value = Math.round(keep.volume * 100); fillRange(vol);
vol.addEventListener("input", () => { keep.volume = vol.value / 100; engine.setVolume(keep.volume); fillRange(vol); persist(); });

// ---- the radio ----

const fromLink = Number(link.get("tape"));
let seed = Number.isInteger(fromLink) && fromLink >= 1 && fromLink <= 9999 ? fromLink : nextSeed(rnd);
let info = plan(seed);
const pct = (v) => `${Math.round(v * 100)}%`;
const KNOBS = [
  { id: "volume", label: "Volume", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.7 },
  { id: "tempo", label: "Tempo", min: -12, max: 12, step: 1, fmt: (v) => (v === 0 ? "as is" : `${v > 0 ? "+" : ""}${v}`), def: 0 },
  { id: "warmth", label: "Warmth", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.55 },
  { id: "wobble", label: "Wobble", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.4 },
  { id: "hiss", label: "Hiss", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.35 },
];
for (const k of KNOBS) {
  const row = el("div", "row");
  row.innerHTML = `<span class="name"></span><input type="range" aria-label="Radio ${k.label.toLowerCase()}"><output></output>`;
  $(".name", row).textContent = k.label;
  const input = $("input", row);
  Object.assign(input, { min: k.min, max: k.max, step: k.step });
  row.title = "Double-click to reset";
  keep.radio[k.id] = Number.isFinite(keep.radio[k.id]) ? keep.radio[k.id] : k.def;
  const set = (v) => {
    v = Math.round(Math.max(k.min, Math.min(k.max, v)) * 100) / 100;
    keep.radio[k.id] = v; persist(); deck.set(k.id, v);
    input.value = v; fillRange(input); $("output", row).textContent = k.fmt(v);
    if (k.id === "tempo") showTape();
  };
  input.addEventListener("input", () => set(Number(input.value)));
  row.addEventListener("dblclick", () => set(k.def));
  deck.settings[k.id] = keep.radio[k.id];
  input.value = keep.radio[k.id]; fillRange(input); $("output", row).textContent = k.fmt(keep.radio[k.id]);
  $("[data-knobs]").append(row);
}

function showTape() {
  const bpm = info.bpm + (keep.radio.tempo || 0);
  $("[data-title]").textContent = info.title;
  $("[data-mini-title]").textContent = info.title;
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
function startMusic() { wake(); if (!deck.track) deck.load(seed); deck.play(); setPlaying(true); }
function stopMusic() { deck.pause(); setPlaying(false); }
const toggleMusic = () => (deck.playing ? stopMusic() : startMusic());
function setPlaying(on) {
  for (const u of $$("[data-play-icon] use, [data-mini-icon] use")) u.setAttribute("href", on ? "#i-pause" : "#i-play");
  $("[data-play]").setAttribute("aria-label", on ? "Pause" : "Play");
  $("[data-mini-play]").setAttribute("aria-label", on ? "Pause the radio" : "Play the radio");
}
$("[data-play]").addEventListener("click", toggleMusic);
$("[data-mini-play]").addEventListener("click", toggleMusic);
$("[data-next]").addEventListener("click", () => loadTape(nextSeed(rnd, recent), true));
$("[data-restart]").addEventListener("click", () => { wake(); const was = deck.playing; deck.load(seed); if (was) deck.play(); });
$("[data-keep]").addEventListener("click", () => {
  keep.shelf = keep.shelf.includes(seed) ? keep.shelf.filter((x) => x !== seed) : [seed, ...keep.shelf].slice(0, 40);
  persist(); showTape();
});
function renderShelf() {
  const box = $("[data-shelf]");
  if (!keep.shelf.length) { box.replaceChildren(el("span", "none", "Tapes you keep with ♥ wait here.")); return; }
  box.replaceChildren(...keep.shelf.map((s) => {
    const b = el("button", s === seed ? "on" : "", plan(s).title);
    b.title = tapeLabel(s);
    b.addEventListener("click", () => loadTape(s, true));
    return b;
  }));
}

document.addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, select, textarea")) return;
  if (e.key === "Escape" && openPanel) return open(openPanel);
  if (e.target.closest?.("button") && (e.key === " " || e.key === "Enter")) return;
  if (e.key === " ") { e.preventDefault(); toggleMusic(); }
  else if (e.key === "ArrowRight") $("[data-next]").click();
  else if (e.key === "ArrowLeft") $("[data-restart]").click();
  else if (e.key === "f" || e.key === "F") $("[data-fullscreen]").click();
  else if (e.key === "h" || e.key === "H") document.body.classList.toggle("hide-ui");
});

// ---- the focus timer ----

const MODES = { focus: "Focus", short: "Short break", long: "Long break" };
const timer = { mode: "focus", left: LENGTHS[keep.lengths].focus * 60, running: false, endAt: 0 };
const minutesOf = (mode) => LENGTHS[keep.lengths][mode];
function setMode(mode) {
  timer.mode = mode; timer.running = false; timer.left = minutesOf(mode) * 60;
  for (const b of $$("[data-modes] button")) b.setAttribute("aria-checked", String(b.dataset.mode === mode));
  showTimer();
}
for (const b of $$("[data-modes] button")) { b.setAttribute("role", "radio"); b.addEventListener("click", () => setMode(b.dataset.mode)); }
$("[data-lengths]").replaceChildren(...LENGTHS.map((l, i) => {
  const b = el("button", "", l.name);
  b.setAttribute("role", "radio"); b.title = `${l.focus} minutes of focus, ${l.short} minute breaks, a ${l.long} minute break every fourth`;
  b.addEventListener("click", () => { keep.lengths = i; persist(); for (const x of $$("[data-lengths] button")) x.setAttribute("aria-checked", String(x === b)); if (!timer.running) setMode(timer.mode); });
  b.setAttribute("aria-checked", String(i === keep.lengths));
  return b;
}));
$("[data-timer-go]").addEventListener("click", () => {
  if (timer.running) { timer.left = Math.max(0, (timer.endAt - Date.now()) / 1000); timer.running = false; }
  else { if (timer.left <= 0) timer.left = minutesOf(timer.mode) * 60; timer.endAt = Date.now() + timer.left * 1000; timer.running = true; }
  showTimer();
});
$("[data-timer-reset]").addEventListener("click", () => setMode(timer.mode));
function showTimer() {
  const left = timer.running ? Math.max(0, (timer.endAt - Date.now()) / 1000) : timer.left, total = minutesOf(timer.mode) * 60;
  const m = Math.floor(Math.ceil(left) / 60), s = Math.ceil(left) % 60, text = `${m}:${String(s).padStart(2, "0")}`;
  $("[data-timer-time]").textContent = text;
  $("[data-timer-chip]").textContent = timer.running || (left > 0 && left < total) ? text : "";
  $("[data-timer-what]").textContent = timer.running ? (timer.mode === "focus" ? "Focusing" : "On a break: stretch, sip, look away from the screen") : MODES[timer.mode];
  $("[data-timer-go]").textContent = timer.running ? "Pause" : left < total && left > 0 ? "Resume" : "Start";
  const n = keep.beans.n;
  $("[data-beans]").textContent = n ? "●".repeat(Math.min(12, n)) + (n > 12 ? ` ${n}` : "") : "";
  $("[data-beans]").title = `${n} focus session${n === 1 ? "" : "s"} finished today`;
}
function timerDone() {
  timer.running = false;
  bell();
  const was = timer.mode;
  if (was === "focus") {
    if (keep.beans.day !== new Date().toDateString()) keep.beans = { day: new Date().toDateString(), n: 0 };
    keep.beans.n++; persist();
    setMode(keep.beans.n % 4 === 0 ? "long" : "short");
  } else setMode("focus");
  toast(was === "focus" ? "Focus done. Time for a break." : "Break's over. Back to it when you're ready.", 5000);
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

// ---- to do ----

function renderTodos() {
  const ul = $("[data-todos]");
  ul.replaceChildren(...keep.todos.map((t, i) => {
    const li = el("li", t.done ? "done" : "");
    li.innerHTML = `<input type="checkbox" aria-label="Done"><span></span><button class="icon" title="Remove" aria-label="Remove">×</button>`;
    $("span", li).textContent = t.text;
    $("input", li).checked = !!t.done;
    $("input", li).addEventListener("change", (e) => { t.done = e.target.checked; persist(); renderTodos(); });
    $("button", li).addEventListener("click", () => { keep.todos.splice(i, 1); persist(); renderTodos(); });
    return li;
  }));
  $("[data-todo-empty]").hidden = keep.todos.length > 0;
  $("[data-todo-clear]").hidden = !keep.todos.some((t) => t.done);
  const left = keep.todos.filter((t) => !t.done).length;
  $("[data-todo-count]").textContent = left ? String(left) : "";
}
$("[data-todo-form]").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("[data-todo-input]"), text = input.value.trim();
  if (!text) return;
  keep.todos = [...keep.todos, { text, done: false }].slice(-40);
  input.value = ""; persist(); renderTodos();
});
$("[data-todo-clear]").addEventListener("click", () => { keep.todos = keep.todos.filter((t) => !t.done); persist(); renderTodos(); });

// ---- link, sleep timer ----

function updateLink() {
  if (!keep.scene) return;
  const p = new URLSearchParams({ s: keep.scene, t: keep.time, m: keep.mix, tape: String(seed) });
  history.replaceState(null, "", `#${p.toString().replace(/%3D/g, "=").replace(/%2C/g, ",")}`);
}
$("[data-copy-link]").addEventListener("click", async () => {
  updateLink();
  try { await navigator.clipboard.writeText(location.href); toast("Link copied: it opens this scene, these sounds and this tape."); }
  catch { prompt("Copy this link:", location.href); }
});
$("[data-sleep]").addEventListener("change", (e) => {
  state.sleep.total = Number(e.target.value) * 60;
  state.sleep.started = performance.now();
  wake();
  if (sleepNode) sleepNode.gain.setTargetAtTime(1, ctx.currentTime, 0.2);
  $(".sleep").classList.toggle("on", state.sleep.total > 0);
  if (state.sleep.total) toast(`Everything fades out over the next ${e.target.selectedOptions[0].text}.`);
});

// ---- the loop ----

new ResizeObserver(() => { glass.resize(); if (current()?.drawn) drawn.resize(); }).observe($("[data-stage]"));
const PART_NAMES = { intro: "Intro", a: "Groove", b: "Melody", break: "Break", outro: "Outro" };
const partOf = (beat) => { let b = 0; for (const f of FORM) { if (beat < (b + f.bars) * 4) return f.part; b += f.bars; } return "outro"; };
let prev = performance.now(), lastSlot = "";

function tick(now) {
  const dt = Math.min(0.1, (now - prev) / 1000);
  prev = now;
  const s = current();
  if (s?.drawn) drawn.frame(now / 1000, dt, drawnHour());
  glass.frame(now / 1000, dt);
  // a scene with day / dusk / night pictures moves on with the clock
  if (s?.times && keep.time === "clock" && photoTime() !== lastSlot) { if (lastSlot) showScene(s); lastSlot = photoTime(); }

  if (openPanel === "music") {
    const pos = deck.position(), bpm = info.bpm + (keep.radio.tempo || 0), length = (FORM.reduce((n, f) => n + f.bars, 0) * 4 * 60) / bpm;
    const at = deck.track ? (pos.beat * 60) / deck.bpm : 0;
    $("[data-counter]").textContent = clock(at);
    $("[data-length]").textContent = clock(length);
    $("[data-progress]").style.width = `${Math.min(100, (100 * at) / length)}%`;
    $("[data-part]").textContent = deck.playing ? PART_NAMES[partOf(pos.beat)] : deck.track ? "Paused" : "Press play";
  }
  if (timer.running) { if (Date.now() >= timer.endAt) timerDone(); else showTimer(); }

  if (state.sleep.total && ctx) {
    const elapsed = (now - state.sleep.started) / 1000, left = state.sleep.total - elapsed;
    sleepNode.gain.setTargetAtTime(sleepGain(elapsed, state.sleep.total), ctx.currentTime, 0.4);
    if (left <= 0) {
      stopMusic(); setHushed(true);
      sleepNode.gain.setTargetAtTime(1, ctx.currentTime, 0.2);
      state.sleep.total = 0; $("[data-sleep]").value = "0"; $(".sleep").classList.remove("on");
      toast("Goodnight.", 6000);
    }
  }
  requestAnimationFrame(tick);
}

// ---- open up ----

function credits(list, note) {
  const box = $("[data-credits]");
  box.className = "credits";
  box.replaceChildren(el("h3", "", "Pictures"), el("ul"));
  for (const [what, by, terms] of list) $("ul", box).append(el("li", "", `${what}: ${by} (${terms})`));
  if (note) box.append(el("p", "small", note));
}

async function start() {
  let have = [];
  if (location.protocol !== "file:") try {   // the offline copy has no pictures beside it
    const r = await fetch("scenes/manifest.json", { cache: "no-cache" });
    if (r.ok) { const m = await r.json(); have = Array.isArray(m.scenes) ? m.scenes : []; if (have.length) credits(m.credits || [], m.note); }
  } catch { /* no pictures here: drawn views */ }
  state.photos = have.length > 0;
  state.list = sceneList(state.photos, have);
  state.groups = SCENE_GROUPS.filter((g) => state.list.some((s) => s.group === g)).concat(state.photos ? [] : ["Drawn"]);
  if (!state.photos) $("[data-credits]").replaceChildren(el("p", "small", "This copy has the Cosy Rooms (AI-generated for Rainlight, then chosen and prepared by hand) and draws the other views as you watch. The website's Rainlight has the full set of scenes."));
  const first = state.list.find((s) => s.id === keep.scene) ?? state.list[0];
  sceneTab = first.group;
  renderSceneTabs(); renderCards();
  if (keep.mix && keep.keepSounds) applyMix(decodeMix(keep.mix));
  pickScene(first.id, { sounds: !(keep.mix && keep.keepSounds) && !(keep.mix && first.id === saved.scene) });
  if (keep.mix && first.id === saved.scene && !keep.keepSounds) applyMix(decodeMix(keep.mix));
  if (keep.glass !== null) setGlass(keep.glass, false);
  applyStill();
  glass.resize();
  requestAnimationFrame(tick);
}

renderSounds();
if (keep.hushed) setHushed(true);
showTape();
setMode("focus");
renderTodos();
poke();
start();
