// Rain Window: the page. Knobs on the sill drive the Engine (sound) and the Scene (view). MIT licence.
import { SOUNDS, PRESETS, fullMix, encodeMix, decodeMix, presetName, sleepGain } from "./core.js";
import { Engine } from "./audio.js";
import { Scene } from "./scene.js";

const $ = (s, el = document) => el.querySelector(s);
const STORE = "rain-window.v1";

const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(state.keep)); } catch { /* private mode: fine */ } };

const fromLink = location.hash.length > 1 ? decodeMix(decodeURIComponent(location.hash.slice(1))) : null;
const state = {
  mix: fromLink ?? (saved.last ? decodeMix(saved.last) : fullMix(PRESETS[0].mix)),
  keep: { last: saved.last ?? "", mine: Array.isArray(saved.mine) ? saved.mine.slice(0, 8) : [], volume: saved.volume ?? 0.8, still: saved.still ?? matchMedia("(prefers-reduced-motion: reduce)").matches },
  sleep: { total: 0, started: 0 },
};

const scene = new Scene($("[data-view]"));
const engine = new Engine((id) => scene.strike(id));
engine.setVolume(state.keep.volume);
scene.still = state.keep.still;

// ---- knobs ----

const cells = {};
for (const s of SOUNDS) {
  const cell = document.createElement("div");
  cell.className = "knob-cell";
  cell.innerHTML = `<div class="knob" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-label="${s.label}" title="${s.hint}"></div>
    <span class="knob-label" title="Click to turn on or off">${s.label}</span><span class="knob-pct"></span>`;
  $("[data-knobs]").append(cell);
  cells[s.id] = cell;
  const knob = $(".knob", cell);
  let last = 0.5;
  const set = (v) => { setLevel(s.id, v); };
  knob.addEventListener("pointerdown", (e) => {
    knob.setPointerCapture(e.pointerId);
    const y0 = e.clientY, v0 = state.mix[s.id];
    const move = (ev) => set(v0 + (y0 - ev.clientY) / 160);
    const up = () => { knob.removeEventListener("pointermove", move); knob.removeEventListener("pointerup", up); knob.removeEventListener("pointercancel", up); };
    knob.addEventListener("pointermove", move); knob.addEventListener("pointerup", up); knob.addEventListener("pointercancel", up);
  });
  knob.addEventListener("wheel", (e) => { e.preventDefault(); set(state.mix[s.id] - Math.sign(e.deltaY) * 0.05); }, { passive: false });
  knob.addEventListener("keydown", (e) => {
    const v = state.mix[s.id];
    const next = { ArrowUp: v + 0.05, ArrowRight: v + 0.05, ArrowDown: v - 0.05, ArrowLeft: v - 0.05, PageUp: v + 0.2, PageDown: v - 0.2, Home: 0, End: 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault(); set(next);
  });
  const toggle = () => { const v = state.mix[s.id]; if (v > 0) { last = v; set(0); } else set(last || 0.5); };
  knob.addEventListener("dblclick", toggle);
  $(".knob-label", cell).addEventListener("click", toggle);
}

function setLevel(id, v, quiet = false) {
  v = Math.max(0, Math.min(1, Math.round(v * 100) / 100));
  state.mix[id] = v;
  engine.set(id, v);
  if (!quiet) afterChange();
}

function afterChange() {
  for (const s of SOUNDS) {
    const v = state.mix[s.id], cell = cells[s.id];
    $(".knob", cell).style.setProperty("--v", v);
    $(".knob", cell).setAttribute("aria-valuenow", Math.round(v * 100));
    $(".knob-pct", cell).textContent = v > 0 ? `${Math.round(v * 100)}%` : "";
    cell.classList.toggle("off", v === 0);
  }
  scene.set(state.mix);
  const code = encodeMix(state.mix);
  state.keep.last = code;
  persist();
  history.replaceState(null, "", code ? `#${code}` : location.pathname + location.search);
  const name = presetName(state.mix) || state.keep.mine.find((m) => m.code === code)?.name || "";
  $("[data-mood]").textContent = name;
  document.querySelectorAll(".card").forEach((c) => c.classList.toggle("on", c.dataset.code === code));
  $("[data-cat]").classList.toggle("on", state.mix.purr > 0);
}

function applyMix(m) {
  for (const s of SOUNDS) setLevel(s.id, m[s.id] ?? 0, true);
  afterChange();
}

// ---- moods (presets and kept mixes) ----

function renderCards() {
  const box = $("[data-presets]");
  box.innerHTML = "";
  const add = (name, mix, note, remove) => {
    const b = document.createElement("button");
    b.className = "card";
    b.dataset.code = encodeMix(mix);
    b.style.setProperty("--tilt", `${(Math.random() * 3 - 1.5).toFixed(2)}deg`);
    b.innerHTML = `${escapeHtml(name)}<small>${escapeHtml(note)}</small>`;
    b.addEventListener("click", (e) => {
      if (e.target.closest(".x")) return;
      applyMix(mix);
      if (!engine.playing) start();
    });
    if (remove) {
      const x = document.createElement("span");
      x.className = "x"; x.textContent = "×"; x.title = "Forget this mix"; x.setAttribute("role", "button");
      x.addEventListener("click", remove);
      b.append(x);
    }
    box.append(b);
  };
  for (const p of PRESETS) add(p.name, fullMix(p.mix), describe(fullMix(p.mix)));
  state.keep.mine.forEach((m, i) => add(m.name, decodeMix(m.code), "Kept mix", () => { state.keep.mine.splice(i, 1); persist(); renderCards(); afterChange(); }));
}

function describe(m) {
  return SOUNDS.filter((s) => m[s.id] > 0).sort((a, b) => m[b.id] - m[a.id]).slice(0, 3).map((s) => s.label.toLowerCase()).join(", ");
}

const escapeHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

$("[data-save-mix]").addEventListener("click", () => {
  const code = encodeMix(state.mix);
  if (!code) return say("Turn some sounds up first.");
  const name = (prompt("Name this mix:", describe(state.mix)) || "").trim().slice(0, 40);
  if (!name) return;
  state.keep.mine = [{ name, code }, ...state.keep.mine.filter((m) => m.code !== code)].slice(0, 8);
  persist(); renderCards(); afterChange();
  say(`Kept “${name}” in this browser.`);
});

$("[data-copy-link]").addEventListener("click", async () => {
  const url = location.href.split("#")[0] + "#" + encodeMix(state.mix);
  try { await navigator.clipboard.writeText(url); say("Link copied. It opens with this mix."); }
  catch { prompt("Copy this link:", url); }
});

$("[data-quiet]").addEventListener("click", () => applyMix(fullMix()));

let sayTimer = 0;
function say(text) {
  const m = $("[data-mood]");
  m.textContent = text;
  clearTimeout(sayTimer);
  sayTimer = setTimeout(afterChange, 2600);
}

// ---- playback ----

function start() {
  engine.start();
  $("[data-open]").hidden = true;
  const p = $("[data-play]");
  p.textContent = "Pause"; p.setAttribute("aria-pressed", "true");
  if (state.sleep.total) state.sleep.started = performance.now();
}

function stop() {
  engine.pause();
  const p = $("[data-play]");
  p.textContent = "Play"; p.setAttribute("aria-pressed", "false");
}

$("[data-open]").addEventListener("click", start);
$("[data-play]").addEventListener("click", () => (engine.playing ? stop() : start()));
document.addEventListener("keydown", (e) => {
  if (e.key === " " && !e.target.closest("input, select, button, .knob, textarea")) { e.preventDefault(); engine.playing ? stop() : start(); }
});

const vol = $("[data-volume]");
vol.value = Math.round(state.keep.volume * 100);
const showVol = () => { $("[data-vol-out]").textContent = `${vol.value}%`; };
showVol();
vol.addEventListener("input", () => { state.keep.volume = vol.value / 100; engine.setVolume(state.keep.volume); showVol(); persist(); });

$("[data-sleep]").addEventListener("change", (e) => {
  state.sleep.total = Number(e.target.value) * 60;
  state.sleep.started = performance.now();
  engine.setSleep(1);
  if (state.sleep.total && !engine.playing) start();
});

const still = $("[data-still]");
still.checked = state.keep.still;
still.addEventListener("change", () => { scene.still = still.checked; state.keep.still = still.checked; persist(); });

// ---- the loop: view, clock, sleep timer ----

new ResizeObserver(() => scene.resize()).observe($("[data-view]"));
scene.resize();
let prev = performance.now();
function tick(now) {
  const dt = Math.min(0.1, (now - prev) / 1000);
  prev = now;
  const d = new Date();
  scene.frame(now / 1000, dt, d.getHours() + d.getMinutes() / 60);

  const sec = d.getSeconds(), min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
  $("[data-hh]").setAttribute("transform", `rotate(${hr * 30} 20 20)`);
  $("[data-mh]").setAttribute("transform", `rotate(${min * 6} 20 20)`);
  $("[data-sh]").setAttribute("transform", `rotate(${sec * 6} 20 20)`);
  const tail = $("[data-tail]");
  tail.setAttribute("transform", scene.still ? "" : `rotate(${Math.sin(now / 1400) * 8} 106 56)`);

  if (state.sleep.total && engine.playing) {
    const elapsed = (now - state.sleep.started) / 1000, left = state.sleep.total - elapsed;
    engine.setSleep(sleepGain(elapsed, state.sleep.total));
    $("[data-sleep-left]").textContent = left > 0 ? `Fading out in ${Math.ceil(left / 60)} min` : "";
    if (left <= 0) {
      stop(); engine.setSleep(1);
      state.sleep.total = 0; $("[data-sleep]").value = "0";
      $("[data-sleep-left]").textContent = "Sleep timer finished. Goodnight.";
    }
  }
  requestAnimationFrame(tick);
}

renderCards();
applyMix(state.mix);
requestAnimationFrame(tick);
