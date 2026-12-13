// Night Tape: the page. A cassette that winds as the song plays, piano-key transport, knobs, and a shelf. MIT licence.
import { plan, nextSeed, tapeLabel, clock, rng, FORM } from "./core.js";
import { Deck } from "./audio.js";

const $ = (s, el = document) => el.querySelector(s);
const STORE = "night-tape.v1";
const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
const keep = {
  shelf: Array.isArray(saved.shelf) ? saved.shelf.filter(Number.isInteger).slice(0, 40) : [],
  settings: saved.settings ?? {},
  still: saved.still ?? matchMedia("(prefers-reduced-motion: reduce)").matches,
};
const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(keep)); } catch { /* private mode */ } };

const rnd = rng((Date.now() % 1e9) >>> 0);
const recent = [];
const deck = new Deck({ onEnd: () => loadTape(nextSeed(rnd, recent), true) });

const fromLink = Number(new URLSearchParams(location.hash.slice(1)).get("tape"));
let seed = Number.isInteger(fromLink) && fromLink >= 1 && fromLink <= 9999 ? fromLink : nextSeed(rnd);
let info = plan(seed);

// ---- knobs ----

const KNOBS = [
  { id: "tempo", label: "Tempo", min: -12, max: 12, step: 1, fmt: (v) => (v === 0 ? "as written" : (v > 0 ? `+${v}` : `${v}`) + " bpm"), def: 0 },
  { id: "warmth", label: "Warmth", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.55 },
  { id: "wobble", label: "Wobble", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.4 },
  { id: "hiss", label: "Hiss", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.35 },
  { id: "rain", label: "Rain", min: 0, max: 1, step: 0.05, fmt: pct, def: 0 },
  { id: "volume", label: "Volume", min: 0, max: 1, step: 0.05, fmt: pct, def: 0.8 },
];
function pct(v) { return `${Math.round(v * 100)}%`; }

for (const k of KNOBS) {
  const cell = document.createElement("div");
  cell.className = "knob-cell";
  cell.innerHTML = `<div class="knob" role="slider" tabindex="0" aria-label="${k.label}" aria-valuemin="${k.min}" aria-valuemax="${k.max}"></div><span class="knob-label">${k.label}</span><span class="knob-val"></span>`;
  $("[data-knobs]").append(cell);
  const knob = $(".knob", cell);
  const show = (v) => {
    knob.style.setProperty("--v", (v - k.min) / (k.max - k.min));
    knob.setAttribute("aria-valuenow", v);
    knob.setAttribute("aria-valuetext", k.fmt(v));
    $(".knob-val", cell).textContent = k.fmt(v);
  };
  const set = (v) => {
    v = Math.max(k.min, Math.min(k.max, Math.round(v / k.step) * k.step));
    v = Math.round(v * 100) / 100;
    keep.settings[k.id] = v; persist();
    deck.set(k.id, v); show(v);
    if (k.id === "tempo") showInfo();
  };
  const range = k.max - k.min;
  knob.addEventListener("pointerdown", (e) => {
    knob.setPointerCapture(e.pointerId);
    const y0 = e.clientY, v0 = keep.settings[k.id];
    const move = (ev) => set(v0 + ((y0 - ev.clientY) / 160) * range);
    const up = () => { knob.removeEventListener("pointermove", move); knob.removeEventListener("pointerup", up); };
    knob.addEventListener("pointermove", move); knob.addEventListener("pointerup", up);
  });
  knob.addEventListener("wheel", (e) => { e.preventDefault(); set(keep.settings[k.id] - Math.sign(e.deltaY) * k.step); }, { passive: false });
  knob.addEventListener("keydown", (e) => {
    const v = keep.settings[k.id];
    const next = { ArrowUp: v + k.step, ArrowRight: v + k.step, ArrowDown: v - k.step, ArrowLeft: v - k.step, Home: k.min, End: k.max }[e.key];
    if (next === undefined) return;
    e.preventDefault(); e.stopPropagation(); set(next);
  });
  knob.addEventListener("dblclick", () => set(k.def));
  keep.settings[k.id] = Number.isFinite(keep.settings[k.id]) ? keep.settings[k.id] : k.def;
  deck.settings[k.id] = keep.settings[k.id];
  show(keep.settings[k.id]);
}

// ---- the tape ----

function showInfo() {
  const bpm = info.bpm + (keep.settings.tempo || 0);
  $("[data-title]").textContent = info.title;
  $("[data-meta]").textContent = `${tapeLabel(seed)} · ${info.keyName} · ${bpm} bpm`;
  $("[data-side]").textContent = seed % 2 ? "A" : "B";
  $("[data-tape-no]").value = seed;
  $("[data-keep]").setAttribute("aria-pressed", String(keep.shelf.includes(seed)));
  document.title = `${info.title} · Night Tape`;
  history.replaceState(null, "", `#tape=${seed}`);
}

function loadTape(s, play) {
  seed = s;
  info = plan(seed);
  recent.push(seed);
  if (recent.length > 12) recent.shift();
  if (deck.ctx || play) deck.load(seed);
  showInfo();
  renderShelf();
  if (play) start();
}

function start() {
  if (!deck.track) deck.load(seed);
  deck.play();
  setPlaying(true);
}
function stop() { deck.pause(); setPlaying(false); }
function setPlaying(on) {
  $("[data-play]").setAttribute("aria-pressed", String(on));
  $("[data-play-label]").textContent = on ? "Pause" : "Play";
  $("[data-play-icon]").innerHTML = on ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/>' : '<path d="M7 5v14l12-7z" fill="currentColor"/>';
}

$("[data-play]").addEventListener("click", () => (deck.playing ? stop() : start()));
$("[data-next]").addEventListener("click", () => loadTape(nextSeed(rnd, recent), true));
$("[data-restart]").addEventListener("click", () => { deck.load(seed); if (deck.playing) deck.play(); });
$("[data-keep]").addEventListener("click", () => {
  keep.shelf = keep.shelf.includes(seed) ? keep.shelf.filter((x) => x !== seed) : [seed, ...keep.shelf].slice(0, 40);
  persist(); showInfo(); renderShelf();
});
$("[data-load]").addEventListener("click", () => {
  const n = Math.round(Number($("[data-tape-no]").value));
  if (n >= 1 && n <= 9999) loadTape(n, true);
});
$("[data-tape-no]").addEventListener("keydown", (e) => { if (e.key === "Enter") $("[data-load]").click(); });
$("[data-share]").addEventListener("click", async () => {
  const url = `${location.href.split("#")[0]}#tape=${seed}`;
  try { await navigator.clipboard.writeText(url); flash("Link copied"); } catch { prompt("Copy this link:", url); }
});
const still = $("[data-still]");
still.checked = keep.still;
still.addEventListener("change", () => { keep.still = still.checked; persist(); });

document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, select, textarea, .knob")) return;
  if (e.key === " ") { e.preventDefault(); deck.playing ? stop() : start(); }
  if (e.key === "ArrowRight") $("[data-next]").click();
  if (e.key === "ArrowLeft") $("[data-restart]").click();
});

let flashTimer = 0;
function flash(text) {
  $("[data-part]").textContent = text;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => (flashTimer = 0), 1800);
}

// ---- the shelf ----

const COLOURS = ["#e07a5f", "#81b29a", "#f2cc8f", "#3d5a80", "#9c89b8", "#ef8354", "#5fa8d3"];
function spine(s, onForget) {
  const li = document.createElement("li");
  li.className = "spine-row";
  const p = plan(s), b = document.createElement("button");
  b.className = "spine" + (s === seed ? " now" : "");
  b.style.setProperty("--c", COLOURS[s % COLOURS.length]);
  b.innerHTML = `<span></span><small>${tapeLabel(s).replace("Tape ", "#")}</small>`;
  b.firstChild.textContent = p.title;
  b.title = `${p.title}: ${p.keyName}, ${p.bpm} bpm`;
  b.addEventListener("click", () => loadTape(s, true));
  li.append(b);
  if (onForget) {
    const x = document.createElement("button");
    x.className = "forget"; x.textContent = "×"; x.title = "Take it off the shelf"; x.setAttribute("aria-label", `Take ${p.title} off the shelf`);
    x.addEventListener("click", onForget);
    li.append(x);
  }
  return li;
}
function renderShelf() {
  const shelf = $("[data-shelf]"), rec = $("[data-recent]");
  shelf.replaceChildren(...keep.shelf.map((s) => spine(s, () => { keep.shelf = keep.shelf.filter((x) => x !== s); persist(); showInfo(); renderShelf(); })));
  $("[data-shelf-empty]").hidden = keep.shelf.length > 0;
  rec.replaceChildren(...[...new Set(recent)].reverse().filter((s) => s !== seed).slice(0, 8).map((s) => spine(s)));
}

// ---- reels, counter, VU ----

const reelL = $("[data-reel-l]"), reelR = $("[data-reel-r]"), tapeL = $("[data-tape-l]"), tapeR = $("[data-tape-r]");
let angle = 0, needle = 0, prev = performance.now();
const partOf = (beat) => {
  let b = 0;
  for (const f of FORM) { if (beat < (b + f.bars) * 4) return f.part; b += f.bars; }
  return "outro";
};
const PART_NAMES = { intro: "Intro", a: "Groove", b: "Melody", break: "Break", outro: "Outro" };

function tick(now) {
  const dt = Math.min(0.1, (now - prev) / 1000);
  prev = now;
  const pos = deck.position(), total = deck.track ? deck.track.seconds * (deck.track.bpm / deck.bpm) : (info ? (FORM.reduce((s, f) => s + f.bars, 0) * 4 * 60) / info.bpm : 0);
  const progress = deck.track ? Math.min(1, pos.beat / deck.track.beats) : 0;
  // Tape moves from the left reel to the right as the song plays.
  tapeL.setAttribute("r", (15 + 19 * Math.sqrt(1 - progress)).toFixed(1));
  tapeR.setAttribute("r", (15 + 19 * Math.sqrt(progress)).toFixed(1));
  if (deck.playing && !keep.still) angle = (angle + dt * 120) % 360;
  reelL.setAttribute("transform", `rotate(${angle} 140 117)`);
  reelR.setAttribute("transform", `rotate(${angle} 260 117)`);
  $("[data-counter]").textContent = clock(deck.track ? (pos.beat * 60) / deck.bpm : 0);
  $("[data-length]").textContent = clock(total);
  if (!flashTimer) $("[data-part]").textContent = deck.playing ? PART_NAMES[partOf(pos.beat)] : deck.track ? "Paused" : "Press play";
  const target = deck.playing ? deck.level() : 0;
  needle += (target - needle) * (1 - Math.exp(-dt * (target > needle ? 12 : 3)));
  $("[data-needle]").style.transform = `rotate(${-48 + needle * 96}deg)`;
  requestAnimationFrame(tick);
}

showInfo();
renderShelf();
requestAnimationFrame(tick);
