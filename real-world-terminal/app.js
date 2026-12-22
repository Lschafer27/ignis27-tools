// Real World Terminal: the desktop. Windows, taskbar, folders, Run box (Ctrl+K), alerts, and the apps drawn from core.js
// (the newer apps draw themselves from win-*.js). Everything is kept in this browser (localStorage); Settings saves and
// loads backups. MIT licence.
import * as C from "./core.js";
import * as F from "./feeds.js";
import * as X from "./house.js";
import * as MN from "./money.js";
import * as DY from "./days.js";
import { install as installHome } from "./win-home.js";
import { install as installMoney } from "./win-money.js";
import { install as installPets } from "./win-pets.js";
import { install as installGarden } from "./win-garden.js";
import { install as installHouse } from "./win-house.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = C.esc;
const KEY = "ignis.rwt.desk", WKEY = "ignis.rwt.windows";

// ======================================================== pixel icons (12x12)
const PAL = { k: "#2b2b2b", y: "#f2c230", o: "#d98a1a", a: "#c98a4a", b: "#9a6330", g: "#5f9a52", r: "#b8432f", w: "#fffdf7", p: "#e9e2cf",
  s: "#a9b3bd", h: "#7a4a26", e: "#e0b84a", d: "#bfe0b0", m: "#8c8471", n: "#e0795a", c: "#a9b3bd", l: "#6fa8d9",
  f: "#e8c25a", F: "#c99a2e", t: "#3f8a74", u: "#4f86d9", v: "#a865d6", G: "#2f7a3a", q: "#f0d9b0" };
const ART = {
  today: ["....o..o....", ".o........o.", "....yyyy....", "...yyyyyy...", "o.yyyyyyyy.o", "..yyyyyyyy..", "..yyyyyyyy..", "o.yyyyyyyy.o", "...yyyyyy...", "....yyyy....", ".o........o.", "....o..o...."],
  shopping: ["......g.....", "....kkgk....", "...k....k...", "..k......k..", "kkkkkkkkkkkk", "kaaaaaaaaaak", ".kababababk.", ".kaaaaaaaak.", ".kababababk.", "..kaaaaaak..", "..kkkkkkkk..", "............"],
  recipes: ["............", ".kkkkkkkkkk.", ".krrrrrrrrk.", ".krwwwwwwrk.", ".krwkkkkwrk.", ".krwwwwwwrk.", ".krwkkkwwrk.", ".krwwwwwwrk.", ".krrrrrrrrk.", ".kpppppppppk", ".kkkkkkkkkkk", "............"],
  meals: ["...s..s..s..", "..s..s..s...", "...s..s..s..", "............", "kkkkkkkkkkkk", "kwwwwwwwwwwk", ".kwwwwwwwwk.", ".kwggwwggwk.", "..kwwwwwwk..", "...kkkkkk...", "....kkkk....", "............"],
  chores: ["..........h.", ".........h..", "........h...", ".......h....", "......h.....", ".....h......", "...eeee.....", "..eeeeee....", ".eeeeeee....", "eeeeeee.....", "e.e.e.e.....", "............"],
  calendar: ["..k.....k...", "kkkkkkkkkkkk", "krrrrrrrrrrk", "kkkkkkkkkkkk", "kwwwwwwwwwwk", "kwkwkwkwkwwk", "kwwwwwwwwwwk", "kwkwkwkrrwwk", "kwwwwwwrrwwk", "kwkwkwkwkwwk", "kwwwwwwwwwwk", "kkkkkkkkkkkk"],
  timers: ["....kkkk....", ".....kk.....", "...kkkkkk...", "..kwwwwwwk..", ".kwwwwkwwwk.", ".kwwwwkwwwk.", ".kwwwwkwwwk.", ".kwwwwwkkwk.", ".kwwwwwwwwk.", "..kwwwwwwk..", "...kkkkkk...", "............"],
  notes: [".kkkkkkkkkk.", ".kyyyyyyyyk.", ".kyyyyyyyyk.", ".kykkkkkkyk.", ".kyyyyyyyyk.", ".kykkkkkyyk.", ".kyyyyyyyyk.", ".kykkkkkkyk.", ".kyyyyyyyyk.", ".kykkkyyyyk.", ".kyyyyyyyyk.", ".kkkkkkkkkk."],
  calc: [".kkkkkkkkkk.", ".kddddddddk.", ".kddddkkddk.", ".kddddddddk.", ".kmmmmmmmmk.", ".kwmwmwmnmk.", ".kmmmmmmmmk.", ".kwmwmwmnmk.", ".kmmmmmmmmk.", ".kwmwmwmnmk.", ".kmmmmmmmmk.", ".kkkkkkkkkk."],
  home: [".....kk.....", "....krrk....", "...krrrrk...", "..krrrrrrk..", ".krrrrrrrrk.", "kkwwwwwwwwkk", ".kwkkwwkkwk.", ".kwkuwwkukk.", ".kwkkwwkkwk.", ".kwwwwhhwwk.", ".kwwwwhhwwk.", ".kkkkkkkkkk."],
  money: ["............", "..kkkkkkkk..", ".kGGGGGGGGk.", "kGGGGkkGGGGk", "kGGGkGGGGGGk", "kGGGGkkGGGGk", "kGGGGGGkGGGk", "kGGGGkkGGGGk", ".kGGGGGGGGk.", "..kkkkkkkk..", "............", "............"],
  pets: ["..kk....kk..", ".kak....kak.", ".kaak..kaak.", "..kaakkaak..", "..kaaaaaak..", ".kaakaakaak.", ".kaaaaaaaak.", ".kaaakkaaak.", "..kaaaaaak..", "...kkkkkk...", "............", "............"],
  garden: ["....g..g....", "...ggggg....", "..gg.gg.g...", "....g.g.....", "....gg......", ".....g......", "kkkkkkkkkkkk", "kbbbbbbbbbbk", "kbhbbhbbhbbk", "kbbbbbbbbbbk", ".kkkkkkkkkk.", "............"],
  tasks: [".kkkkkkkkkk.", ".kwwwwwwwwk.", ".kwkkwwwwwk.", ".kwkkwkkkwk.", ".kwwwwwwwwk.", ".kwkkwwwwwk.", ".kwktwkkkwk.", ".kwwwwwwwwk.", ".kwkkwwwwwk.", ".kwkkwkkkwk.", ".kwwwwwwwwk.", ".kkkkkkkkkk."],
  dinner: ["....kkkk....", "..kknnyykk..", ".kunnnyyyvk.", ".kuunnyyvvk.", "kuuuukkvvvvk", "kggggkkttttk", "kgggggtttttk", ".kggggtttk..", ".kgggrrttk..", "..kkrrrrk...", "....kkkk....", "............"],
  links: ["............", "...kkkk.....", "..kuuuuk....", ".kuk..kuk...", ".kuk..kuk...", "..kukkkuk...", "...kukkuk...", "...kuk..kuk.", "...kuk..kuk.", "....kuuuuk..", ".....kkkk...", "............"],
  writing: ["..........kk", ".........kyk", "........kyk.", ".......kyk..", "......kyk...", ".....kyk....", "....kyk.....", "...kqk......", "..kkk.......", "..k.........", "kkkkkkkk....", "............"],
  "f-kitchen": ["............", "kkkkk.......", "kfffkkkkkkk.", "kffffffffffk", "kfffffffffFk", "kfffkkkkffFk", "kffkwwwwkfFk", "kffkwrrwkfFk", "kfffkkkkffFk", "kfffffffffFk", "kFFFFFFFFFFk", "kkkkkkkkkkkk"],
  "f-house": ["............", "kkkkk.......", "kfffkkkkkkk.", "kffffffffffk", "kffffkkfffFk", "kfffkrrkffFk", "kffkrrrrkfFk", "kfffkwwkffFk", "kfffkwhkffFk", "kfffffffffFk", "kFFFFFFFFFFk", "kkkkkkkkkkkk"],
  "f-plans": ["............", "kkkkk.......", "kfffkkkkkkk.", "kffffffffffk", "kfffkkkkkfFk", "kfffkrrrkfFk", "kfffkwkwkfFk", "kfffkwwwkfFk", "kfffkkkkkfFk", "kfffffffffFk", "kFFFFFFFFFFk", "kkkkkkkkkkkk"],
  "f-tools": ["............", "kkkkk.......", "kfffkkkkkkk.", "kffffffffffk", "kffffkkkffFk", "kfffkwwwkfFk", "kfffkwkwkfFk", "kfffkwwkkfFk", "kffffkkkffFk", "kfffffffffFk", "kFFFFFFFFFFk", "kkkkkkkkkkkk"],
  settings: ["....kkkk....", ".kk.kcck.kk.", ".kckkcckkck.", "..kcccccck..", "kkkcckkcckkk", "kccck..kccck", "kccck..kccck", "kkkcckkcckkk", "..kcccccck..", ".kckkcckkck.", ".kk.kcck.kk.", "....kkkk...."],
};
function icon(id) {
  let r = "";
  ART[id].forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${PAL[ch]}"/>`; }));
  return `<svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}

// ======================================================== apps
const APPS = {
  today: { name: "Today", w: 660, h: 540 }, shopping: { name: "Shopping", w: 780, h: 580 }, recipes: { name: "Recipes", w: 820, h: 590 },
  meals: { name: "Meals", w: 940, h: 560 }, chores: { name: "Chores", w: 820, h: 560 }, calendar: { name: "Calendar", w: 920, h: 610 },
  timers: { name: "Timers", w: 660, h: 560 }, notes: { name: "Notes", w: 740, h: 540 }, calc: { name: "Calculator", w: 560, h: 420 }, settings: { name: "Settings", w: 640, h: 580 },
  home: { name: "Home", w: 900, h: 600 }, money: { name: "Money", w: 960, h: 620 }, pets: { name: "Pets", w: 960, h: 620 }, garden: { name: "Garden", w: 1000, h: 640 },
  tasks: { name: "Tasks", w: 700, h: 560 }, dinner: { name: "Dinner", w: 760, h: 560 }, links: { name: "Links", w: 680, h: 520 }, writing: { name: "Writing", w: 900, h: 600 },
};
/** The desktop keeps seven icons: apps on their own and folders that open to show the rest. */
const DESK = [["today"], ["f-kitchen", "Kitchen", ["shopping", "recipes", "meals", "dinner"]], ["f-house", "Household", ["home", "chores", "garden", "pets"]], ["money"],
  ["f-plans", "Plans", ["calendar", "tasks", "notes", "writing", "links"]], ["f-tools", "Tools", ["timers", "calc"]], ["settings"]];
const HELP = {
  today: ["Your day at a glance: what's on, which chores are due, what's for dinner, the shopping still to get and any timers running.", "Click a heading to open that app.", "Press Ctrl+K anywhere to search or quick add: \"milk 2l\", \"dentist tue 9:30\", \"gym every mon and thu 7am\", \"remind me to call the bank friday at 2\", \"tea 4 min\", \"note: call the plumber\"."],
  shopping: ["Lists are grouped by category. Pick the shop on a list and use ↑↓ on a group to set that shop's walking order; every list for that shop then follows it.", "The item box suggests things you've bought before and remembers their category.", "Templates are lists you never tick, like \"Picnic basics\": start a new list from one.", "The Pantry knows what you have. Staples you mark as run out can go on a list in one click, and ticking a bought item restocks it."],
  recipes: ["Ingredients are kept exactly as you write them. Change the servings to scale every amount, \"1 1/2 cups\" included.", "Tick ingredients and send them to a shopping list; they remember which recipe they're for.", "A step that mentions minutes gets a timer button."],
  meals: ["Put recipes on the week. Servings scale each recipe.", "\"Put on the list\" adds the whole week's shopping with amounts combined (2 onions + 1 onion = 3 onions), skips what the pantry has, and updates its own lines if you change the plan and run it again."],
  chores: ["Pick the days and who does each chore. \"Take turns\" rotates through everyone, one person per week the chore runs.", "Click a box to tick it. The streak counts days in a row where everything due was done.", "Print a blank chart for the fridge."],
  calendar: ["Click a day to see it and add events. Events can repeat daily, weekly, monthly or yearly, span several days, and have a colour and a reminder.", "Reminders ring while this page is open (turn on browser notifications in Settings to hear about them in another tab).", "Import an .ics file from another calendar, or export yours."],
  timers: ["Kitchen timers keep counting if you reload the page, and ring with the sound picked in Settings.", "Focus runs work sessions with short breaks and a long break every few sessions. Your days in a row are counted."],
  notes: ["Write \"[ ] milk\" for a checklist line and tick it in Read view. \"# \" starts a heading, **bold** and _italic_ work.", "\"Send to a list\" puts the unticked items (or bullet lines) on a shopping list."],
  calc: ["Type a sum or use the keys: + − × ÷, ^ for powers, brackets. Enter works it out.", "10% is 0.1, and 50 + 10% is 55 (10% of 50 added on). Between two numbers, 7 % 3 is the remainder: 1.", "Click a line on the tape to use its answer again."],
  settings: ["Everything you type stays in this browser on this computer. Nothing is uploaded.", "Save a backup now and then, and load it on another computer to carry your desk over. Loading merges: nothing already here is lost."],
};

// ======================================================== state
function loadState() { try { const raw = localStorage.getItem(KEY); return raw ? C.normalize(JSON.parse(raw)) : null; } catch { return null; } }
let S = loadState();
const firstVisit = !S;
if (!S) S = C.demoState(C.today());   // a first visit opens straight onto the sample household, cleared in one click
let saveOK = true;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveOK = true; }
  catch { if (saveOK) toast("This browser won't keep your changes (storage is full or blocked). Save a backup from Settings."); saveOK = false; }
}
const ui = {
  shopping: { list: null, view: "list", edit: null }, recipes: { id: null, edit: false, servings: null, skip: new Set(), q: "", to: "" },
  meals: { week: 0, to: "" }, chores: { chart: null, week: 0, manage: false }, calendar: { ym: C.today().slice(0, 7), sel: C.today(), view: "month", edit: null },
  notes: { id: null, edit: false, to: "" }, calc: { expr: "", tape: [] }, help: {},
  home: { tab: "overview", edit: null }, money: { tab: "overview", ym: C.today().slice(0, 7), edit: null }, pets: { pet: null, tab: "profile", chart: "" },
  garden: { tab: "beds", sowing: "", sel: null }, tasks: { edit: null }, dinner: { angle: 0, result: null, spinning: false }, links: { edit: null }, writing: { tab: "today" },
};
const T = () => C.today();
const brain = () => C.brainFrom(S.lists, S.pantry);
const realLists = () => S.lists.filter((l) => !l.isTemplate);
/** A shopping list to add to: the one named, else the open one, else the first, else a new "Shopping". */
function targetList(id) {
  if (id === "__new") { const l = C.newList("Shopping"); S.lists.push(l); return l; }
  return S.lists.find((l) => l.id === id && !l.isTemplate) || realLists().find((l) => l.id === ui.shopping.list) || realLists()[0] || (() => { const l = C.newList("Shopping"); S.lists.push(l); return l; })();
}
const listOptions = (cur) => realLists().map((l) => `<option value="${h(l.id)}"${l.id === cur ? " selected" : ""}>${h(l.title)}</option>`).join("") + `<option value="__new">A new list</option>`;

// ======================================================== windows
const desk = $("[data-desktop]"), layer = $("[data-windows]");
let wins = [];
try { wins = (JSON.parse(localStorage.getItem(WKEY) || "[]") || []).filter((w) => APPS[w.app]); } catch { wins = []; }
const els = new Map();
const saveWins = () => { try { localStorage.setItem(WKEY, JSON.stringify(wins)); } catch { /* fine */ } };
const front = () => wins[wins.length - 1];

function openApp(app, { focus = true } = {}) {
  let w = wins.find((x) => x.app === app);
  if (w) { w.min = false; wins = wins.filter((x) => x !== w).concat(w); }
  else {
    const W = desk.clientWidth || 1280, H = desk.clientHeight || 700, n = wins.filter((x) => !x.min).length, left = (iconsEl.offsetWidth || 90) + 18;
    const ww = Math.min(APPS[app].w, W - left - 6), hh = Math.min(APPS[app].h, H - 20);
    w = { app, x: Math.max(Math.min(left, W - ww - 6), Math.min(left + n * 30, W - ww - 6)), y: Math.max(6, Math.min(12 + n * 26, H - hh - 6)), w: ww, h: hh, min: false, max: false };
    wins.push(w);
  }
  saveWins(); layoutWins(); paint(app); paintChrome();
  const el = els.get(app);
  if (focus && el) { if (S.settings.motion) { el.classList.add("opening"); setTimeout(() => el.classList.remove("opening"), 200); } el.querySelector(".win-body")?.focus({ preventScroll: true }); }
}
function closeApp(app) { wins = wins.filter((x) => x.app !== app); els.get(app)?.remove(); els.delete(app); saveWins(); layoutWins(); paintChrome(); }
function raise(app) { const w = wins.find((x) => x.app === app); if (!w || front() === w) return; wins = wins.filter((x) => x !== w).concat(w); saveWins(); layoutWins(); paintChrome(); }

function layoutWins() {
  wins.forEach((w, i) => {
    let el = els.get(w.app);
    if (!el) {
      el = document.createElement("section");
      el.className = "win"; el.dataset.app = w.app; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", APPS[w.app].name);
      el.innerHTML = `<header class="titlebar" data-drag>${icon(w.app)}<h2>${h(APPS[w.app].name)}</h2>
        <button data-win="help" aria-pressed="false" title="Help" aria-label="Help">?</button><button data-win="min" title="Minimise" aria-label="Minimise">_</button>
        <button data-win="max" title="Maximise" aria-label="Maximise">□</button><button data-win="close" title="Close" aria-label="Close">×</button></header>
        <div class="win-body" tabindex="-1"></div><span class="grip" data-grip aria-hidden="true"></span>`;
      layer.appendChild(el); els.set(w.app, el);
    }
    Object.assign(el.style, { left: w.x + "px", top: w.y + "px", width: w.w + "px", height: w.h + "px", zIndex: 10 + i });
    el.classList.toggle("min", !!w.min); el.classList.toggle("max", !!w.max); el.classList.toggle("front", w === front() && !w.min);
    el.querySelector('[data-win="help"]').setAttribute("aria-pressed", ui.help[w.app] ? "true" : "false");
  });
}

layer.addEventListener("pointerdown", (ev) => {
  const el = ev.target.closest(".win"); if (!el) return;
  const app = el.dataset.app; raise(app);
  const drag = ev.target.closest("[data-drag]") && !ev.target.closest("button"), grip = ev.target.closest("[data-grip]");
  const w = wins.find((x) => x.app === app);
  if (!(drag || grip) || w.max || window.matchMedia("(max-width: 820px)").matches) return;
  ev.preventDefault();
  const sx = ev.clientX, sy = ev.clientY, o = { ...w }, W = desk.clientWidth, H = desk.clientHeight;
  const move = (e) => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (drag) { w.x = Math.max(-o.w + 80, Math.min(W - 80, o.x + dx)); w.y = Math.max(0, Math.min(H - 30, o.y + dy)); }
    else { w.w = Math.max(300, Math.min(W - o.x, o.w + dx)); w.h = Math.max(180, Math.min(H - o.y, o.h + dy)); }
    Object.assign(el.style, { left: w.x + "px", top: w.y + "px", width: w.w + "px", height: w.h + "px" });
  };
  const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); saveWins(); };
  addEventListener("pointermove", move); addEventListener("pointerup", up);
});
layer.addEventListener("dblclick", (ev) => { const t = ev.target.closest("[data-drag]"); if (t && !ev.target.closest("button")) { const w = wins.find((x) => x.app === t.parentElement.dataset.app); w.max = !w.max; saveWins(); layoutWins(); } });

// ======================================================== painting
const VIEWS = {};
function paint(app) {
  const el = els.get(app); if (!el) return;
  const body = el.querySelector(".win-body");
  const a = document.activeElement, fk = a && body.contains(a) ? a.dataset.fk : null, selStart = fk && "selectionStart" in a ? a.selectionStart : null;
  const scroll = [...body.querySelectorAll("[data-keep-scroll]")].map((x) => x.scrollTop), top = body.scrollTop;
  const help = ui.help[app] ? `<div class="helpbox"><h3>How ${h(APPS[app].name)} works</h3><ul>${HELP[app].map((t) => `<li>${h(t)}</li>`).join("")}</ul></div>` : "";
  const out = VIEWS[app](), split = typeof out === "object";
  body.className = "win-body" + (split ? " split" : "");
  body.innerHTML = split ? `<aside data-keep-scroll>${out.aside}</aside><section data-keep-scroll>${help}${out.main}</section>` : help + out;
  body.scrollTop = top; [...body.querySelectorAll("[data-keep-scroll]")].forEach((x, i) => (x.scrollTop = scroll[i] || 0));
  if (fk) { const n = body.querySelector(`[data-fk="${fk}"]`); if (n) { n.focus({ preventScroll: true }); if (selStart !== null && "setSelectionRange" in n) try { n.setSelectionRange(selStart, selStart); } catch { /* number inputs */ } } }
  live();
}
function paintAll() { for (const w of wins) paint(w.app); paintChrome(); }
function commit() { save(); paintAll(); }
/** Runs a change with an Undo button on the toast (the whole desk is restored, so any change can be undone). */
function undoable(msg, fn) { const snap = JSON.stringify(S); fn(); commit(); toast(msg, () => { S = C.normalize(JSON.parse(snap)); commit(); toast("Undone."); }); }

// ======================================================== chrome: icons, menu, taskbar, tray, clock
const iconsEl = $("[data-icons]"), menuEl = $("[data-menu]"), startBtn = $("[data-start]");
function paintChrome() {
  iconsEl.innerHTML = DESK.map(([id, name, kids]) => kids
    ? `<button class="icon folder${kids.some((k) => wins.some((w) => w.app === k)) ? " open" : ""}${folderOpen === id ? " on" : ""}" data-folder="${id}" aria-haspopup="true" aria-expanded="${folderOpen === id}" title="${h(name)}: ${h(kids.map((k) => APPS[k].name).join(", "))}">${icon(id)}<span>${h(name)}</span></button>`
    : `<button class="icon${wins.some((w) => w.app === id) ? " open" : ""}" data-open="${id}" title="Open ${h(APPS[id].name)}">${icon(id)}<span>${h(APPS[id].name)}</span></button>`).join("") +
    (folderOpen ? folderPop() : "");
  if (folderOpen) {   // beside its folder icon
    const fb = iconsEl.querySelector(`[data-folder="${folderOpen}"]`), pop = iconsEl.querySelector(".folder-pop");
    pop.style.left = fb.offsetLeft + fb.offsetWidth + 6 + "px"; pop.style.top = fb.offsetTop + "px";
  }
  $("[data-tasks]").innerHTML = wins.map((w) => `<button class="task${w === front() && !w.min ? " front" : ""}" data-task="${w.app}" title="${h(APPS[w.app].name)}">${icon(w.app)}${h(APPS[w.app].name)}</button>`).join("");
  document.body.className = `rwt wall-${S.settings.wallpaper}${S.settings.motion ? " motion" : ""}`;
  tray();
}
function tray() {
  const now = Date.now(), running = S.timers.filter((t) => t.state === "running" || t.state === "done");
  $("[data-tray]").innerHTML = running.slice(0, 3).map((t) => `<button class="chip" data-tray-timer title="${h(t.name)}">${t.state === "done" ? "⏰" : "⏱"} ${h(t.name.slice(0, 12))} <b data-live="${h(t.id)}">${C.clock(C.remaining(t, now))}</b></button>`).join("");
}
function clockTick() {
  const n = new Date(), c = $("[data-clock]");
  c.textContent = `${C.shortDate(C.today(n))}  ${String(n.getHours()).padStart(2, "0")}:${String(n.getMinutes()).padStart(2, "0")}`;
  c.title = C.longDate(C.today(n));
}
let folderOpen = null;
function folderPop() {
  const [id, name, kids] = DESK.find((d) => d[0] === folderOpen);
  return `<div class="folder-pop" role="group" aria-label="${h(name)} folder" data-pop="${id}"><div class="fp-h">${icon(id)}<strong>${h(name)}</strong><button class="b ic sm" data-folder-close aria-label="Close the ${h(name)} folder">×</button></div>
    <div class="fp-grid">${kids.map((k) => `<button class="icon${wins.some((w) => w.app === k) ? " open" : ""}" data-open="${k}" title="Open ${h(APPS[k].name)}">${icon(k)}<span>${h(APPS[k].name)}</span></button>`).join("")}</div></div>`;
}
function folder(id) {
  folderOpen = folderOpen === id ? null : id; paintChrome();
  if (folderOpen) iconsEl.querySelector(".folder-pop [data-open]")?.focus(); else iconsEl.querySelector(`[data-folder="${id}"]`)?.focus();
}
iconsEl.addEventListener("click", (e) => {
  const f = e.target.closest("[data-folder]"); if (f) { folder(f.dataset.folder); return; }
  if (e.target.closest("[data-folder-close]")) { folder(folderOpen); return; }
  const b = e.target.closest("[data-open]"); if (b) { folderOpen = null; openApp(b.dataset.open); }
});
iconsEl.addEventListener("keydown", (e) => { if (e.key === "Escape" && folderOpen) { e.stopPropagation(); folder(folderOpen); } });
$("[data-tasks]").addEventListener("click", (e) => {
  const b = e.target.closest("[data-task]"); if (!b) return;
  const w = wins.find((x) => x.app === b.dataset.task);
  if (w === front() && !w.min) { w.min = true; saveWins(); layoutWins(); paintChrome(); } else openApp(w.app);
});
$("[data-tray]").addEventListener("click", (e) => { if (e.target.closest("[data-tray-timer]")) openApp("timers"); });
function menu(open) {
  menuEl.hidden = !open; startBtn.setAttribute("aria-expanded", String(open));
  if (open) {
    menuEl.innerHTML = `<div class="menu-cols">` + DESK.map(([id, name, kids]) => kids
      ? `<div class="menu-grp" role="group" aria-label="${h(name)}"><div class="menu-h">${h(name)}</div>${kids.map((k) => `<button role="menuitem" data-open="${k}">${icon(k)}${h(APPS[k].name)}</button>`).join("")}</div>`
      : `<div class="menu-grp"><button role="menuitem" data-open="${id}">${icon(id)}${h(APPS[id].name)}</button></div>`).join("") + `</div>` +
      `<hr><div class="menu-foot">Real World Terminal, free and open source (MIT) from <a href="/" data-home>Ignis27 Studios</a> · <a href="https://github.com/Lschafer27/ignis27-tools/tree/main/real-world-terminal">Source</a></div>`;
    menuEl.querySelector("button").focus();
  }
}
startBtn.addEventListener("click", () => menu(menuEl.hidden));
menuEl.addEventListener("click", (e) => { const b = e.target.closest("[data-open]"); if (b) { menu(false); openApp(b.dataset.open); } });
document.addEventListener("pointerdown", (e) => { if (!menuEl.hidden && !e.target.closest("[data-menu],[data-start]")) menu(false); if (folderOpen && !e.target.closest(".icons")) { folderOpen = null; paintChrome(); } if (!runPop.hidden && !e.target.closest(".run")) runPop.hidden = true; });

// ======================================================== toast + alerts + sound
const toastEl = $("[data-toast]"); let toastTimer;
function toast(msg, undo) {
  toastEl.innerHTML = `<span>${h(msg)}</span>${undo ? '<button class="b sm" data-undo>Undo</button>' : ""}`; toastEl.hidden = false;
  if (undo) toastEl.querySelector("[data-undo]").onclick = () => { toastEl.hidden = true; undo(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (toastEl.hidden = true), undo ? 7000 : 3500);
}
let actx;
function ring(kind = S.settings.sound) {
  if (kind === "none") return;
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
    const vol = Math.max(0, Math.min(1, S.settings.volume ?? 0.6)) * 0.35, t0 = actx.currentTime + 0.02;
    const note = (f, at, dur, type = "sine", v = vol) => {
      const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(v, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g).connect(actx.destination); o.start(t0 + at); o.stop(t0 + at + dur + 0.05);
    };
    const tunes = {
      chime: () => { for (const r of [0, 1.1]) [880, 1108.7, 1318.5].forEach((f, i) => note(f, r + i * 0.18, 1.1)); },
      bell: () => { for (const r of [0, 1.4]) { note(660, r, 2); note(1320, r, 1.2, "sine", vol * 0.4); note(1980, r, 0.6, "sine", vol * 0.2); } },
      soft: () => { [523.3, 659.3, 784].forEach((f, i) => note(f, i * 0.32, 0.9, "triangle")); },
      kitchen: () => { for (let i = 0; i < 6; i++) note(1046.5, i * 0.22 + Math.floor(i / 3) * 0.4, 0.12, "square", vol * 0.35); },
    };
    (tunes[kind] || tunes.chime)();
  } catch { /* no audio here */ }
}
const alertsEl = $("[data-alerts]");
function alertCard({ title, text, cls = "", snooze }) {
  ring();
  if (S.settings.notify && document.hidden && "Notification" in window && Notification.permission === "granted") try { new Notification(title, { body: text }); } catch { /* fine */ }
  const a = document.createElement("div");
  a.className = "alert " + cls; a.setAttribute("role", "alertdialog");
  a.innerHTML = `<strong>${h(title)}</strong><div class="small">${h(text)}</div><div class="row">${snooze ? '<button class="b" data-snooze>Snooze 5 min</button>' : ""}<button class="b go" data-ok>OK</button></div>`;
  a.querySelector("[data-ok]").onclick = () => a.remove();
  if (snooze) a.querySelector("[data-snooze]").onclick = () => { snooze(); a.remove(); };
  alertsEl.appendChild(a); a.querySelector("[data-ok]").focus({ preventScroll: true });
  while (alertsEl.children.length > 4) alertsEl.firstChild.remove();
}

// ======================================================== the one-second loop
let lastDay = T();
function live() {
  const now = Date.now();
  for (const el of $$("[data-live]")) {
    const t = S.timers.find((x) => x.id === el.dataset.live); if (!t) continue;
    const r = C.remaining(t, now); el.textContent = C.clock(r);
    const dial = el.closest(".dial"); if (dial) dial.style.setProperty("--p", String(1 - r / Math.max(1, t.duration)));
  }
}
function tick() {
  const now = new Date(), fired = C.tickTimers(S.timers, now.getTime());
  for (const t of fired) {
    if (t.kind === "focus") {
      S.timers = S.timers.filter((x) => x !== t);
      const brk = C.focusFinished(S.focus, C.today(now), Math.round(t.duration / 60));
      if (S.focus.autoNext) C.startTimer(C.addTimer(S.timers, brk.isLong ? "Long break" : "Short break", brk.minutes * 60, false, "break"), now.getTime());
      alertCard({ title: "Focus session done", text: `Well done. ${S.focus.autoNext ? "Your" : "Time for a"} ${brk.minutes} minute ${brk.isLong ? "long " : ""}break${S.focus.autoNext ? " has started" : ""}.`, cls: "brk" });
    } else if (t.kind === "break") {
      S.timers = S.timers.filter((x) => x !== t);
      alertCard({ title: "Break over", text: "Ready for the next focus session? Start it in Timers.", cls: "brk" });
    } else {
      alertCard({ title: `${t.name}: time's up`, text: `${C.clock(t.duration)} timer${t.repeat ? " (it has started again)" : ""}.`,
        snooze: () => { const s = C.addTimer(S.timers, t.name + " (snoozed)", 300); C.startTimer(s); commit(); } });
    }
  }
  const due = C.dueReminders(S.events, now, S.rung);
  for (const r of due) {
    S.rung[r.key] = now.toISOString();
    alertCard({ title: r.event.title, text: `${C.shortDate(r.day)}${r.event.time ? " at " + r.event.time : " (all day)"}`, cls: "rem",
      snooze: () => { C.startTimer(C.addTimer(S.timers, r.event.title, 300)); commit(); } });
  }
  if (fired.length || due.length) {
    for (const k of Object.keys(S.rung)) if (now - new Date(S.rung[k]) > 3 * 86400000) delete S.rung[k];
    commit();
  }
  if (T() !== lastDay) { lastDay = T(); paintAll(); }
  live(); clockTick();
  if (now.getSeconds() === 0) tray();
}

// ======================================================== events inside windows
const ACT = {}, CHG = {}, INP = {};
layer.addEventListener("click", (ev) => {
  const wb = ev.target.closest("[data-win]");
  if (wb) {
    const app = wb.closest(".win").dataset.app, w = wins.find((x) => x.app === app);
    if (wb.dataset.win === "close") closeApp(app);
    else if (wb.dataset.win === "min") { w.min = true; saveWins(); layoutWins(); paintChrome(); }
    else if (wb.dataset.win === "max") { w.max = !w.max; saveWins(); layoutWins(); }
    else { ui.help[app] = !ui.help[app]; layoutWins(); paint(app); }
    return;
  }
  const b = ev.target.closest("[data-a]"); if (!b || b.disabled) return;
  const fn = ACT[b.dataset.a]; if (fn) { ev.preventDefault(); fn(b, ev); }
});
layer.addEventListener("change", (ev) => { const el = ev.target.closest("[data-c]"); if (el && CHG[el.dataset.c]) CHG[el.dataset.c](el, ev); });
layer.addEventListener("input", (ev) => { const el = ev.target.closest("[data-i]"); if (el && INP[el.dataset.i]) INP[el.dataset.i](el, ev); });
layer.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && !ev.shiftKey) { const el = ev.target.closest("[data-enter]"); if (el && ACT[el.dataset.enter]) { ev.preventDefault(); ACT[el.dataset.enter](el, ev); return; } }
  // non-button controls drawn in SVG (bed plants) and label file pickers answer Enter and Space like buttons
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches?.('[role="button"][data-a]:not(button), label[tabindex]')) {
    ev.preventDefault();
    if (ev.target.matches("label")) ev.target.querySelector("input")?.click(); else ACT[ev.target.dataset.a]?.(ev.target, ev);
  }
});
const win = (el) => el.closest(".win");
const field = (el, name) => win(el).querySelector(`[data-f="${name}"]`);
function download(name, text, type = "text/plain") {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function printPage(html) {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const w = window.open(url, "_blank"); if (!w) download("print.html", html, "text/html");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const slug = (s) => String(s || "export").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "export";
const opt = (v, label, cur) => `<option value="${h(v)}"${String(v) === String(cur) ? " selected" : ""}>${h(label)}</option>`;
const memberOf = (chart, id) => chart.members.find((m) => m.id === id);

// ======================================================== TODAY
VIEWS.today = () => {
  const t = T(), hr = new Date().getHours(), greet = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
  const empty = !S.lists.length && !S.recipes.length && !S.events.length && !S.charts.length && !S.notes.length;
  let o = `<div class="today-head"><h3>${greet}</h3><span class="muted">${h(C.longDate(t))}</span></div>`;
  if (empty) o += `<div class="card" style="margin-bottom:10px"><h3>Welcome to your Real World Terminal</h3><p>A small desktop for everyday things: shopping, recipes, meals, chores, the calendar, timers and notes. It all stays in this browser; nothing is uploaded.</p>
    <div class="row"><button class="b go" data-a="demo">Look around a sample household</button><button class="b" data-a="open" data-app="shopping">Start with a shopping list</button><button class="b" data-a="open" data-app="calendar">Start with the calendar</button></div>
    <p class="small muted" style="margin:8px 0 0">The sample can be cleared again in Settings. Press <b>Ctrl+K</b> anywhere to search or quick add.</p></div>`;
  const evs = (d) => C.eventsOn(S.events, d).map((e) => `<button class="ev-row" style="--c:${C.colourHex(e.color)}" data-a="go-event" data-id="${h(e.id)}" data-d="${d}"><span class="t">${e.time || "all day"}</span><span>${h(e.title)}</span></button>`).join("");
  if (S.sample) o += `<div class="helpbox sample-note" style="margin-bottom:10px"><strong>This is a made-up sample household</strong> so every app has something in it to try.
    <div class="row" style="margin-top:6px"><button class="b go sm" data-a="start-own">Start my own desk</button><span class="small muted">Clears the sample (you can bring it back from Settings). Nothing is uploaded.</span></div></div>`;
  const evT = evs(t), evM = evs(C.addDays(t, 1));
  o += `<div class="today-grid"><div class="card"><h3><button class="b sm" data-a="open" data-app="calendar">Calendar</button><span class="muted small">today</span></h3>${evT || '<div class="empty">Nothing on today.</div>'}${evM ? `<div class="small muted" style="margin-top:6px">Tomorrow</div>${evM}` : ""}</div>`;
  const due = F.dueItems(S, t, C.addDays(t, 3), t);
  o += `<div class="card"><h3><span>Due from your apps</span><span class="muted small">${due.filter((x) => x.late).length ? `${due.filter((x) => x.late).length} overdue` : "next 3 days"}</span></h3>${due.length ? `<div class="stack due-list">${due.slice(0, 9).map((x) => `<button class="due-row${x.late ? " late" : ""}" data-a="go-app" data-app="${x.app}" data-id="${h(x.id)}">${icon(x.app)}<span class="grow">${h(x.title)}</span><span class="small ${x.late ? "late-t" : "muted"}">${x.late ? "⚠ overdue" : x.date === t ? "today" : h(C.shortDate(x.date))}</span></button>`).join("")}${due.length > 9 ? `<span class="small muted">and ${due.length - 9} more in the Calendar</span>` : ""}</div>` : '<div class="empty">Nothing due from Home, Money, Pets, Garden or Tasks.</div>'}</div>`;
  let chores = "";
  for (const ch of S.charts) {
    const occ = C.choreWeek(ch, t).filter((x) => x.date === t);
    chores += occ.map((x) => { const m = memberOf(ch, x.memberId); return `<li class="${x.done ? "done" : ""}"><input type="checkbox" ${x.done ? "checked" : ""} data-c="chore-tick" data-chart="${h(ch.id)}" data-key="${h(x.key)}" aria-label="${h(x.chore.name)}"><span class="grow what">${h(x.chore.name)}</span>${m ? `<span class="who"><i class="dot" style="background:${h(m.color)}"></i>${h(m.name)}</span>` : ""}</li>`; }).join("");
  }
  const streak = S.charts[0] ? C.choreStreak(S.charts[0], t) : 0;
  o += `<div class="card"><h3><button class="b sm" data-a="open" data-app="chores">Chores</button><span class="muted small">${streak ? `${streak} day${streak > 1 ? "s" : ""} in a row` : "due today"}</span></h3>${chores ? `<ul class="ticks">${chores}</ul>` : '<div class="empty">No chores due today.</div>'}</div>`;
  const plan = S.meals[C.weekStart(t)], meals = plan ? C.MEALS.map((m) => { const s = C.mealAt(plan, t, m); if (!s) return ""; const r = S.recipes.find((x) => x.id === s.recipeId); return `<div class="row"><span class="muted" style="width:72px;text-transform:capitalize">${m}</span>${r ? `<button class="b sm" data-a="go-recipe" data-id="${h(r.id)}">${h(r.title)}</button>` : h(s.note || "")}</div>`; }).join("") : "";
  o += `<div class="card"><h3><button class="b sm" data-a="open" data-app="meals">Meals</button><span class="muted small">today</span></h3>${meals || '<div class="empty">Nothing planned.</div>'}</div>`;
  const lists = realLists().map((l) => { const left = l.entries.filter((e) => !e.done).length; return `<div class="row"><button class="b sm" data-a="go-list" data-id="${h(l.id)}">${h(l.title)}</button><span class="muted small">${left ? `${left} to get` : "all ticked"}</span></div>`; }).join("");
  const low = C.lowStaples(S.pantry).length;
  o += `<div class="card"><h3><button class="b sm" data-a="open" data-app="shopping">Shopping</button><span class="muted small">${low ? `${low} staple${low > 1 ? "s" : ""} run out` : ""}</span></h3><div class="stack">${lists || '<div class="empty">No lists yet.</div>'}</div></div>`;
  const tms = S.timers.filter((x) => x.state !== "idle").map((x) => `<div class="row"><span class="grow">${h(x.name)}</span><b data-live="${h(x.id)}">${C.clock(C.remaining(x))}</b></div>`).join("");
  const fd = C.focusDay(S.focus, t), fs = C.focusStreak(S.focus, t);
  o += `<div class="card"><h3><button class="b sm" data-a="open" data-app="timers">Timers</button><span class="muted small">focus: ${fd.sessions} today${fs ? ` · ${fs}-day streak` : ""}</span></h3>${tms || `<div class="row"><span class="muted small grow">No timers running.</span><button class="b sm" data-a="quick-timer" data-min="4" data-name="Tea">Tea 4 min</button><button class="b sm" data-a="quick-timer" data-min="10" data-name="Pasta">Pasta 10</button></div>`}</div>`;
  const pinned = S.notes.filter((n) => n.pinned).map((n) => { const p = C.checkProgress(n.text); return `<div class="row"><button class="b sm" data-a="go-note" data-id="${h(n.id)}">${h(n.title || "Note")}</button>${p.all ? `<span class="muted small">${p.done}/${p.all} ticked</span>` : ""}</div>`; }).join("");
  o += `<div class="card"><h3><button class="b sm" data-a="open" data-app="notes">Pinned notes</button></h3><div class="stack">${pinned || '<div class="empty">Pin a note to see it here.</div>'}</div></div></div>`;
  return o;
};
ACT.open = (b) => openApp(b.dataset.app);
ACT["start-own"] = () => undoable("Cleared the sample. This desk is yours now.", () => { const keep = S.settings; S = C.emptyState(T()); S.settings = keep; });
ACT["go-app"] = (b) => openApp(b.dataset.app);
ACT.demo = () => { S = C.demoState(T()); commit(); toast("Here's a sample household. Clear it any time in Settings."); };
ACT["go-event"] = (b) => { ui.calendar.sel = b.dataset.d; ui.calendar.ym = b.dataset.d.slice(0, 7); ui.calendar.edit = b.dataset.id; openApp("calendar"); };
ACT["go-recipe"] = (b) => { ui.recipes.id = b.dataset.id; ui.recipes.edit = false; ui.recipes.servings = null; openApp("recipes"); };
ACT["go-list"] = (b) => { ui.shopping.list = b.dataset.id; ui.shopping.view = "list"; openApp("shopping"); };
ACT["go-note"] = (b) => { ui.notes.id = b.dataset.id; ui.notes.edit = false; openApp("notes"); };
ACT["quick-timer"] = (b) => { C.startTimer(C.addTimer(S.timers, b.dataset.name, Number(b.dataset.min) * 60)); commit(); toast(`${b.dataset.name}: ${b.dataset.min} minute timer started.`); };
CHG["chore-tick"] = (el) => { const ch = S.charts.find((c) => c.id === el.dataset.chart); const o = C.choreWeek(ch, el.dataset.key.split("@")[1]).find((x) => x.key === el.dataset.key); if (o) { C.toggleChore(ch, o); C.touch(ch); } commit(); };

// ======================================================== SHOPPING
VIEWS.shopping = () => {
  const u = ui.shopping;
  if (!S.lists.find((l) => l.id === u.list)) u.list = (realLists()[0] || S.lists[0])?.id ?? null;
  const pick = (l) => { const left = l.entries.filter((e) => !e.done).length; return `<button class="pick${u.view === "list" && l.id === u.list ? " on" : ""}" data-a="pick-list" data-id="${h(l.id)}">${h(l.title)}<small>${l.isTemplate ? l.entries.length : left || "✓"}</small></button>`; };
  const tpl = S.lists.filter((l) => l.isTemplate);
  const aside = `<div class="side-h">Lists</div>${realLists().map(pick).join("") || '<div class="empty small">No lists yet.</div>'}<button class="b sm" data-a="new-list" style="margin:6px 0 0">+ New list</button>
    ${tpl.length ? `<div class="side-h">Templates</div>${tpl.map(pick).join("")}` : ""}
    <div class="side-h">At home</div><button class="pick${u.view === "pantry" ? " on" : ""}" data-a="pantry">Pantry<small>${C.lowStaples(S.pantry).length ? C.lowStaples(S.pantry).length + " run out" : S.pantry.items.length}</small></button>`;
  if (u.view === "pantry") return { split: true, aside, main: pantryView() };
  const l = S.lists.find((x) => x.id === u.list);
  if (!l) return { split: true, aside, main: `<div class="empty">Make a list to start: <button class="b go" data-a="new-list">+ New list</button></div>` };
  const aisles = S.aisles[C.storeKey(l.store)] || [];
  const groups = C.byAisle(l, aisles), cats = groups.map((g) => g.category);
  const known = new Map(); for (const x of S.lists) for (const e of x.entries) known.set(C.key(e.label), e.label); for (const p of S.pantry.items) known.set(C.key(p.label), p.label);
  let o = `<div class="row"><input class="grow big-title" type="text" value="${h(l.title)}" data-c="list-title" aria-label="List name">
    <span class="chip">${l.isTemplate ? `template · ${l.entries.length} items` : `${l.entries.filter((e) => e.done).length} of ${l.entries.length} ticked`}</span></div>
    <div class="row" style="margin-top:4px"><label class="lbl grow"><span>Shop (sets the aisle order)</span><input type="text" value="${h(l.store)}" data-c="list-store" placeholder="e.g. the corner market" list="rwt-stores"></label></div>
    <datalist id="rwt-stores">${[...new Set(S.lists.map((x) => x.store).filter(Boolean))].map((s) => `<option value="${h(s)}">`).join("")}</datalist>
    ${l.isTemplate ? `<div class="helpbox" style="margin:8px 0">This is a template: it's never ticked off. <button class="b sm go" data-a="from-template">Start a new list from it</button></div>` : ""}
    <div class="addbar"><input type="text" data-f="label" data-fk="add-label" data-enter="add-item" data-i="guess" list="rwt-known" placeholder="Add an item…" aria-label="Item">
      <input type="text" data-f="qty" data-fk="add-qty" data-enter="add-item" placeholder="Qty" aria-label="Quantity"><input type="text" data-f="unit" data-fk="add-unit" data-enter="add-item" placeholder="Unit" aria-label="Unit">
      <select data-f="cat" aria-label="Category">${opt("", "Category: guess", "")}${C.CATEGORIES.map((c) => opt(c, c, "")).join("")}</select><button class="b go" data-a="add-item">Add</button></div>
    <datalist id="rwt-known">${[...known.values()].sort().map((x) => `<option value="${h(x)}">`).join("")}</datalist>`;
  if (!l.entries.length) o += '<div class="empty">Nothing on this list yet. Type above, or send ingredients from Recipes or Meals.</div>';
  groups.forEach((g, gi) => {
    o += `<div class="group-h">${h(g.category)}<span class="line"></span>${l.store || aisles.length ? `<button class="b ic sm" data-a="aisle" data-cat="${h(g.category)}" data-dir="-1" ${gi ? "" : "disabled"} title="Earlier in the shop" aria-label="Move ${h(g.category)} earlier">↑</button><button class="b ic sm" data-a="aisle" data-cat="${h(g.category)}" data-dir="1" ${gi < groups.length - 1 ? "" : "disabled"} title="Later in the shop" aria-label="Move ${h(g.category)} later">↓</button>` : ""}</div><ul class="ticks">`;
    for (const e of g.items) {
      if (ui.shopping.edit === e.id) {
        o += `<li><div class="grow stack"><div class="row"><input class="grow" type="text" value="${h(e.label)}" data-f="e-label" aria-label="Item"><input style="width:60px" type="text" value="${h(e.qty)}" data-f="e-qty" aria-label="Quantity"><input style="width:64px" type="text" value="${h(e.unit)}" data-f="e-unit" aria-label="Unit">
          <select style="width:130px" data-f="e-cat" aria-label="Category">${opt("", "Other", e.category)}${C.CATEGORIES.filter((c) => c !== "Other").map((c) => opt(c, c, e.category)).join("")}${e.category && !C.CATEGORIES.includes(e.category) ? opt(e.category, e.category, e.category) : ""}</select></div>
          <div class="row"><input class="grow" type="text" value="${h(e.notes)}" data-f="e-notes" placeholder="Note (brand, size…)" aria-label="Note"><button class="b go sm" data-a="save-item" data-id="${h(e.id)}">Save</button><button class="b sm" data-a="edit-item" data-id="">Cancel</button></div></div></li>`;
        continue;
      }
      o += `<li class="${e.done ? "done" : ""}"><input type="checkbox" ${e.done ? "checked" : ""} ${l.isTemplate ? "disabled" : ""} data-c="tick-item" data-id="${h(e.id)}" aria-label="${h(C.display(e))}">
        <span class="grow"><span class="what">${h(C.display(e))}</span>${e.notes ? ` <span class="note-line">· ${h(e.notes)}</span>` : ""}</span>
        <span class="acts"><button class="b ic sm" data-a="move-item" data-id="${h(e.id)}" data-dir="-1" aria-label="Up">↑</button><button class="b ic sm" data-a="move-item" data-id="${h(e.id)}" data-dir="1" aria-label="Down">↓</button><button class="b ic sm" data-a="edit-item" data-id="${h(e.id)}" aria-label="Edit">✎</button><button class="b ic sm del" data-a="del-item" data-id="${h(e.id)}" aria-label="Remove">×</button></span></li>`;
    }
    o += "</ul>";
  });
  const low = C.lowStaples(S.pantry).length, ticked = l.entries.filter((e) => e.done).length;
  o += `<div class="foot">${l.isTemplate ? "" : `<button class="b" data-a="clear-ticked" ${ticked ? "" : "disabled"}>Clear ticked (${ticked})</button><button class="b" data-a="restock" ${ticked ? "" : "disabled"} title="Ticked items were bought: mark them as in the pantry">Restock pantry</button><button class="b" data-a="add-low" ${low ? "" : "disabled"}>Add run-out staples (${low})</button>`}
    <button class="b" data-a="copy-list">Copy as a new list</button><button class="b" data-a="toggle-template">${l.isTemplate ? "Make it a normal list" : "Make it a template"}</button>
    <span class="grow"></span><button class="b sm" data-a="list-export" data-k="csv">CSV</button><button class="b sm" data-a="list-export" data-k="md">Markdown</button><button class="b sm" data-a="list-export" data-k="print">Print</button><button class="b sm" data-a="list-export" data-k="blank">Print blank</button><button class="b sm del" data-a="del-list">Delete list</button></div>`;
  return { split: true, aside, main: o };
};
function pantryView() {
  const groups = new Map();
  for (const p of [...S.pantry.items].sort((a, b) => a.label.localeCompare(b.label))) { const c = p.category || "Other"; if (!groups.has(c)) groups.set(c, []); groups.get(c).push(p); }
  const low = C.lowStaples(S.pantry);
  let o = `<h3 style="margin:0 0 4px;font-size:16px">Pantry</h3><p class="muted small" style="margin:0 0 8px">What you have at home. Untick something when it runs out; ★ marks a staple you always want in.
    Meal plans skip what you have.</p>
    <div class="row" style="margin-bottom:10px"><input class="grow" type="text" data-f="p-label" data-fk="p-label" data-enter="pantry-add" placeholder="Add something you keep at home…" aria-label="Pantry item">
    <select style="width:140px" data-f="p-cat" aria-label="Category">${opt("", "Category: guess", "")}${C.CATEGORIES.map((c) => opt(c, c, "")).join("")}</select>
    <label class="check" style="margin:0"><input type="checkbox" data-f="p-staple"> Staple</label><button class="b go" data-a="pantry-add">Add</button></div>`;
  if (low.length) o += `<div class="helpbox" style="margin:0 0 10px">${low.length} staple${low.length > 1 ? "s have" : " has"} run out: ${low.map((x) => h(x.label)).join(", ")}.
    <div class="row" style="margin-top:6px"><select style="width:auto" data-f="p-to" aria-label="List">${listOptions(ui.shopping.list)}</select><button class="b go sm" data-a="pantry-low">Put them on the list</button></div></div>`;
  if (!S.pantry.items.length) o += '<div class="empty">The pantry is empty.</div>';
  for (const [cat, items] of groups) {
    o += `<div class="group-h">${h(cat)}<span class="line"></span></div><ul class="ticks">`;
    for (const p of items) o += `<li class="${p.have ? "" : "done"}"><input type="checkbox" ${p.have ? "checked" : ""} data-c="pantry-have" data-id="${h(p.id)}" aria-label="Have ${h(p.label)}"><span class="grow what">${h(p.label)}</span>${p.have ? "" : '<span class="chip">run out</span>'}
      <button class="star" data-a="pantry-staple" data-id="${h(p.id)}" aria-pressed="${p.staple}" title="Staple" aria-label="Staple">★</button><span class="acts"><button class="b ic sm del" data-a="pantry-del" data-id="${h(p.id)}" aria-label="Remove">×</button></span></li>`;
    o += "</ul>";
  }
  return o;
}
const curList = () => S.lists.find((l) => l.id === ui.shopping.list);
ACT["pick-list"] = (b) => { ui.shopping.list = b.dataset.id; ui.shopping.view = "list"; ui.shopping.edit = null; paint("shopping"); };
ACT.pantry = () => { ui.shopping.view = "pantry"; paint("shopping"); };
ACT["new-list"] = () => { const l = C.newList(`Shopping ${C.shortDate(T())}`); S.lists.push(l); ui.shopping.list = l.id; ui.shopping.view = "list"; commit(); setTimeout(() => els.get("shopping")?.querySelector('[data-fk="add-label"]')?.focus(), 0); };
ACT["add-item"] = (b) => {
  const l = curList(), label = field(b, "label").value.trim(); if (!l || !label) return;
  let qty = field(b, "qty").value.trim(), un = field(b, "unit").value.trim(), lab = label;
  if (!qty && !un) { const q = C.quickGrocery(label); if (q.qty) { qty = q.qty; un = q.unit; lab = q.title; } }
  C.addEntry(l, lab, qty, un, field(b, "cat").value || brain().category(lab)); C.touch(l); commit();
  const n = els.get("shopping").querySelector('[data-fk="add-label"]'); n.value = ""; n.focus();
};
INP.guess = (el) => { const c = field(el, "cat"); if (c && !c.dataset.touched) c.value = el.value.trim() ? brain().category(el.value) : ""; };
layer.addEventListener("change", (e) => { if (e.target.matches('[data-f="cat"]')) e.target.dataset.touched = "1"; });
CHG["list-title"] = (el) => { const l = curList(); l.title = el.value.trim() || "Shopping"; C.touch(l); commit(); };
CHG["list-store"] = (el) => { const l = curList(); l.store = el.value.trim(); C.touch(l); commit(); };
CHG["tick-item"] = (el) => { const l = curList(), e = l.entries.find((x) => x.id === el.dataset.id); e.done = el.checked; C.touch(l); commit(); };
ACT["move-item"] = (b) => { const l = curList(); C.moveInGroup(l, b.dataset.id, Number(b.dataset.dir)); C.touch(l); commit(); };
ACT["edit-item"] = (b) => { ui.shopping.edit = b.dataset.id || null; paint("shopping"); };
ACT["save-item"] = (b) => {
  const l = curList(), e = l.entries.find((x) => x.id === b.dataset.id);
  Object.assign(e, { label: field(b, "e-label").value.trim() || e.label, qty: field(b, "e-qty").value.trim(), unit: field(b, "e-unit").value.trim(), category: field(b, "e-cat").value, notes: field(b, "e-notes").value.trim() });
  ui.shopping.edit = null; C.touch(l); commit();
};
ACT["del-item"] = (b) => { const l = curList(), e = l.entries.find((x) => x.id === b.dataset.id); undoable(`Removed ${e.label}.`, () => { l.entries = l.entries.filter((x) => x !== e); C.touch(l); }); };
ACT.aisle = (b) => {
  const l = curList(), k = C.storeKey(l.store), cats = C.byAisle(l, S.aisles[k] || []).map((g) => g.category);
  S.aisles[k] = C.moveAisle(S.aisles[k] ? [...S.aisles[k]] : [...cats], cats, b.dataset.cat, Number(b.dataset.dir)); commit();
};
ACT["clear-ticked"] = () => { const l = curList(); undoable("Cleared the ticked items.", () => { l.entries = l.entries.filter((e) => !e.done); C.touch(l); }); };
ACT.restock = () => { const n = C.restock(S.pantry, curList()); commit(); toast(n ? `${n} pantry item${n > 1 ? "s" : ""} back in stock.` : "Nothing ticked here was marked as run out in the pantry."); };
ACT["add-low"] = () => { const l = curList(), n = C.addLowTo(S.pantry, l); C.touch(l); commit(); toast(n ? `Added ${n} run-out staple${n > 1 ? "s" : ""}.` : "They're already on the list."); };
ACT["copy-list"] = () => { const l = curList(), n = C.newInstance(l, l.isTemplate ? l.title : `${l.title} (copy)`); S.lists.push(n); ui.shopping.list = n.id; commit(); toast("Made a fresh copy, nothing ticked."); };
ACT["from-template"] = () => { const l = curList(), n = C.newInstance(l, `${l.title} ${C.shortDate(T())}`); S.lists.push(n); ui.shopping.list = n.id; commit(); toast("New list started from the template."); };
ACT["toggle-template"] = () => { const l = curList(); l.isTemplate = !l.isTemplate; if (l.isTemplate) l.entries.forEach((e) => (e.done = false)); C.touch(l); commit(); };
ACT["del-list"] = () => { const l = curList(); undoable(`Deleted "${l.title}".`, () => { S.lists = S.lists.filter((x) => x !== l); ui.shopping.list = null; }); };
ACT["list-export"] = (b) => {
  const l = curList(), aisles = S.aisles[C.storeKey(l.store)] || [], k = b.dataset.k;
  if (k === "csv") download(slug(l.title) + ".csv", C.listCsv(l), "text/csv");
  else if (k === "md") download(slug(l.title) + ".md", C.listMarkdown(l, aisles), "text/markdown");
  else printPage(C.listPrint(l, aisles, k === "blank"));
};
ACT["pantry-add"] = (b) => { const v = field(b, "p-label").value.trim(); if (!v) return; C.pantryAdd(S.pantry, v, field(b, "p-cat").value || C.guessCategory(v), field(b, "p-staple").checked); commit(); els.get("shopping").querySelector('[data-fk="p-label"]')?.focus(); };
CHG["pantry-have"] = (el) => { S.pantry.items.find((x) => x.id === el.dataset.id).have = el.checked; commit(); };
ACT["pantry-staple"] = (b) => { const p = S.pantry.items.find((x) => x.id === b.dataset.id); p.staple = !p.staple; commit(); };
ACT["pantry-del"] = (b) => { const p = S.pantry.items.find((x) => x.id === b.dataset.id); undoable(`Removed ${p.label} from the pantry.`, () => { S.pantry.items = S.pantry.items.filter((x) => x !== p); }); };
ACT["pantry-low"] = (b) => { const l = targetList(field(b, "p-to").value), n = C.addLowTo(S.pantry, l); C.touch(l); commit(); toast(n ? `Added ${n} to "${l.title}".` : `They're already on "${l.title}".`); };

// ======================================================== RECIPES
VIEWS.recipes = () => {
  const u = ui.recipes;
  if (!S.recipes.find((r) => r.id === u.id)) u.id = S.recipes[0]?.id ?? null;
  const q = u.q.toLowerCase().trim();
  const shown = S.recipes.filter((r) => !q || (r.title + " " + r.tags.join(" ") + " " + r.ingredients.map((i) => i.text).join(" ")).toLowerCase().includes(q)).sort((a, b) => a.title.localeCompare(b.title));
  const aside = `<input type="text" value="${h(u.q)}" data-i="recipe-q" data-fk="recipe-q" placeholder="Find a recipe…" aria-label="Find a recipe" style="margin-bottom:6px">
    ${shown.map((r) => `<button class="pick${r.id === u.id ? " on" : ""}" data-a="pick-recipe" data-id="${h(r.id)}">${h(r.title)}</button>`).join("") || '<div class="empty small">No recipes.</div>'}
    <button class="b sm" data-a="new-recipe" style="margin-top:6px">+ New recipe</button>`;
  const r = S.recipes.find((x) => x.id === u.id);
  if (!r) return { split: true, aside, main: `<div class="empty">Your recipe box is empty. <button class="b go" data-a="new-recipe">+ New recipe</button></div>` };
  if (u.edit) return { split: true, aside, main: `<div class="recipe-form">
    <label class="lbl wide"><span>Name</span><input type="text" value="${h(r.title)}" data-c="r-field" data-k="title"></label>
    <label class="lbl"><span>Serves</span><input type="number" min="1" max="99" value="${r.servings}" data-c="r-field" data-k="servings"></label>
    <label class="lbl"><span>Prep (min)</span><input type="number" min="0" value="${r.prepMinutes}" data-c="r-field" data-k="prepMinutes"></label>
    <label class="lbl"><span>Cook (min)</span><input type="number" min="0" value="${r.cookMinutes}" data-c="r-field" data-k="cookMinutes"></label>
    <label class="lbl"><span>Tags</span><input type="text" value="${h(r.tags.join(", "))}" data-c="r-field" data-k="tags" placeholder="soup, quick"></label>
    <label class="lbl wide"><span>Ingredients, one per line, as you'd write them (\"1 1/2 cups flour\", \"salt to taste\")</span><textarea rows="7" data-c="r-field" data-k="ingredients">${h(r.ingredients.map((i) => i.text).join("\n"))}</textarea></label>
    <label class="lbl wide"><span>Method, one step per line</span><textarea rows="6" data-c="r-field" data-k="steps">${h(r.steps.join("\n"))}</textarea></label>
    <label class="lbl wide"><span>Notes</span><textarea rows="2" data-c="r-field" data-k="notes">${h(r.notes)}</textarea></label></div>
    <div class="foot"><button class="b go" data-a="recipe-done">Done</button><span class="grow"></span><button class="b del" data-a="del-recipe">Delete recipe</button></div>` };
  const serves = u.servings || r.servings, f = serves / Math.max(1, r.servings);
  const main = `<div class="row"><h3 style="font-size:18px;margin:0" class="grow">${h(r.title)}</h3><button class="b" data-a="recipe-edit">Edit</button></div>
    <div class="recipe-meta"><span class="serves">Serves <button class="b ic sm" data-a="serves" data-dir="-1" aria-label="Fewer">−</button><output>${serves}</output><button class="b ic sm" data-a="serves" data-dir="1" aria-label="More">+</button></span>
    ${r.prepMinutes ? `<span class="chip">prep ${r.prepMinutes} min</span>` : ""}${r.cookMinutes ? `<span class="chip">cook ${r.cookMinutes} min</span>` : ""}${r.tags.map((t) => `<span class="chip">${h(t)}</span>`).join("")}${f !== 1 ? '<span class="muted small">amounts scaled</span>' : ""}</div>
    <div class="cols2"><div><div class="side-h">Ingredients</div><ul class="ticks">${r.ingredients.map((i) => `<li><input type="checkbox" ${u.skip.has(i.id) ? "" : "checked"} data-c="r-pick" data-id="${h(i.id)}" aria-label="Use ${h(i.text)}"><span class="grow">${h(C.scaleLine(i.text, f))}</span></li>`).join("") || '<li class="empty">No ingredients yet.</li>'}</ul>
      ${r.ingredients.length ? `<div class="row" style="margin-top:8px"><button class="b go sm" data-a="recipe-to-list">Add ticked to</button><select style="width:auto;flex:1" data-f="r-to" aria-label="List">${listOptions(u.to)}</select></div>` : ""}</div>
      <div><div class="side-h">Method</div><ol class="steps">${r.steps.map((s) => { const m = C.stepMinutes(s); return `<li>${h(s)}${m ? ` <button class="b sm" data-a="step-timer" data-min="${m}" title="Start a ${m} minute timer">⏱ ${m} min</button>` : ""}</li>`; }).join("") || '<li class="empty">No steps yet.</li>'}</ol>
      ${r.notes ? `<div class="side-h">Notes</div><p>${h(r.notes)}</p>` : ""}</div></div>
    <div class="foot"><button class="b" data-a="recipe-plan">Plan it this week</button><span class="grow"></span><button class="b sm" data-a="recipe-export" data-k="md">Markdown</button><button class="b sm" data-a="recipe-export" data-k="print">Print</button></div>`;
  return { split: true, aside, main };
};
const curRecipe = () => S.recipes.find((r) => r.id === ui.recipes.id);
INP["recipe-q"] = (el) => { ui.recipes.q = el.value; paint("recipes"); };
ACT["pick-recipe"] = (b) => { Object.assign(ui.recipes, { id: b.dataset.id, edit: false, servings: null, skip: new Set() }); paint("recipes"); };
ACT["new-recipe"] = () => { const r = C.newRecipe("New recipe"); S.recipes.push(r); Object.assign(ui.recipes, { id: r.id, edit: true, servings: null, skip: new Set(), q: "" }); commit(); };
ACT["recipe-edit"] = () => { ui.recipes.edit = true; paint("recipes"); };
ACT["recipe-done"] = () => { ui.recipes.edit = false; ui.recipes.servings = null; commit(); };
CHG["r-field"] = (el) => {
  const r = curRecipe(), k = el.dataset.k, v = el.value;
  if (k === "ingredients") C.setIngredients(r, v); else if (k === "steps") C.setSteps(r, v);
  else if (k === "tags") r.tags = v.split(",").map((t) => t.trim()).filter(Boolean);
  else if (k === "title") r.title = v.trim() || "Recipe"; else if (k === "notes") r.notes = v;
  else r[k] = Math.max(k === "servings" ? 1 : 0, Math.round(Number(v) || 0));
  C.touch(r); save(); paintAll();
};
ACT.serves = (b) => { const r = curRecipe(); ui.recipes.servings = Math.max(1, Math.min(99, (ui.recipes.servings || r.servings) + Number(b.dataset.dir))); paint("recipes"); };
CHG["r-pick"] = (el) => { if (el.checked) ui.recipes.skip.delete(el.dataset.id); else ui.recipes.skip.add(el.dataset.id); };
ACT["recipe-to-list"] = (b) => {
  const r = curRecipe(), l = targetList(field(b, "r-to").value); ui.recipes.to = l.id;
  const f = (ui.recipes.servings || r.servings) / Math.max(1, r.servings);
  const n = C.addRecipeToList(r, r.ingredients.filter((i) => !ui.recipes.skip.has(i.id)).map((i) => i.id), f, l, brain());
  C.touch(l); commit(); toast(n ? `Added ${n} ingredient${n > 1 ? "s" : ""} to "${l.title}".` : `Those are already on "${l.title}".`);
};
ACT["step-timer"] = (b) => { const r = curRecipe(); C.startTimer(C.addTimer(S.timers, r.title, Number(b.dataset.min) * 60)); commit(); toast(`${b.dataset.min} minute timer started.`); };
ACT["recipe-plan"] = () => openApp("meals");
ACT["recipe-export"] = (b) => { const r = curRecipe(), f = (ui.recipes.servings || r.servings) / Math.max(1, r.servings); if (b.dataset.k === "md") download(slug(r.title) + ".md", C.recipeMarkdown(r, f), "text/markdown"); else printPage(C.recipePrint(r, f)); };
ACT["del-recipe"] = () => { const r = curRecipe(); undoable(`Deleted "${r.title}".`, () => { S.recipes = S.recipes.filter((x) => x !== r); ui.recipes.edit = false; }); };

// ======================================================== MEALS
const mealWeek = () => C.addDays(C.weekStart(T()), ui.meals.week * 7);
VIEWS.meals = () => {
  const ws = mealWeek(), plan = S.meals[ws] || { slots: [] }, t = T();
  const recipes = [...S.recipes].sort((a, b) => a.title.localeCompare(b.title));
  let o = `<div class="week-nav"><button class="b ic" data-a="meal-week" data-dir="-1" aria-label="Previous week">‹</button><strong>Week of ${h(C.shortDate(ws))}</strong><button class="b ic" data-a="meal-week" data-dir="1" aria-label="Next week">›</button>
    ${ui.meals.week ? '<button class="b sm" data-a="meal-week" data-dir="0">This week</button>' : ""}<span class="grow"></span><button class="b sm" data-a="meal-copy">Copy last week</button><button class="b sm" data-a="meal-clear" ${plan.slots.length ? "" : "disabled"}>Clear week</button></div>
    <div class="meal-grid"><div></div>`;
  for (let d = 0; d < 7; d++) { const day = C.addDays(ws, d); o += `<div class="h${day === t ? " today" : ""}">${h(C.shortDate(day).replace(/ \w+$/, ""))}</div>`; }
  for (const m of C.MEALS) {
    o += `<div class="m">${m}</div>`;
    for (let d = 0; d < 7; d++) {
      const day = C.addDays(ws, d), s = C.mealAt(plan, day, m), isNote = s && !s.recipeId;
      const val = !s ? "" : isNote ? "__note" : s.recipeId;
      o += `<div class="slot${s ? (isNote ? " note" : " has") : ""}"><select data-c="meal-pick" data-d="${day}" data-m="${m}" aria-label="${m} on ${h(C.shortDate(day))}">${opt("", "—", val)}${recipes.map((r) => opt(r.id, r.title, val)).join("")}${opt("__note", "Something else…", val)}</select>
        ${s && !isNote ? `<label class="small muted row" style="gap:3px">serves <input type="number" min="1" max="99" value="${s.servings}" data-c="meal-serv" data-d="${day}" data-m="${m}" style="width:48px" aria-label="Servings"></label>` : ""}
        ${isNote ? `<input type="text" value="${h(s.note)}" data-c="meal-note" data-d="${day}" data-m="${m}" placeholder="e.g. eating out" aria-label="What's planned">` : ""}</div>`;
    }
  }
  o += "</div>";
  const lines = C.mealShopping(plan, S.recipes);
  o += `<div class="card" style="margin-top:12px"><h3>Shopping for this week<span class="muted small">${lines.length} item${lines.length === 1 ? "" : "s"} from ${new Set(plan.slots.filter((s) => s.recipeId).map((s) => s.recipeId)).size} recipe(s)</span></h3>`;
  if (!lines.length) o += '<div class="empty">Plan some recipes and their ingredients add up here.</div>';
  else {
    o += `<ul class="ticks" style="columns:2;column-gap:20px">${lines.map((l) => { const have = C.pantryHas(S.pantry, l.name); return `<li class="${have ? "done" : ""}" style="break-inside:avoid"><span class="grow"><span class="what">${h([l.qty, l.unit, l.name].filter(Boolean).join(" "))}</span> <span class="note-line">${h(l.recipes.join(", "))}</span></span>${have ? '<span class="chip">in the pantry</span>' : ""}</li>`; }).join("")}</ul>
      <div class="row" style="margin-top:8px"><button class="b go" data-a="meal-to-list">Put on the list</button><select style="width:auto" data-f="m-to" aria-label="List">${listOptions(ui.meals.to)}</select><span class="muted small">Pantry items are skipped. Running it again updates the amounts.</span></div>`;
  }
  return o + "</div>";
};
function mealPlan(create) { const ws = mealWeek(); if (!S.meals[ws] && create) S.meals[ws] = { slots: [] }; return S.meals[ws]; }
ACT["meal-week"] = (b) => { ui.meals.week = Number(b.dataset.dir) === 0 ? 0 : ui.meals.week + Number(b.dataset.dir); paint("meals"); };
CHG["meal-pick"] = (el) => {
  const plan = mealPlan(true), d = el.dataset.d, m = el.dataset.m, v = el.value;
  if (!v) plan.slots = plan.slots.filter((s) => !(s.date === d && s.meal === m));
  else if (v === "__note") C.putMeal(plan, d, m, null, 0, "");
  else C.putMeal(plan, d, m, S.recipes.find((r) => r.id === v));
  commit();
};
CHG["meal-serv"] = (el) => { const s = C.mealAt(mealPlan(true), el.dataset.d, el.dataset.m); s.servings = Math.max(1, Math.round(Number(el.value) || 1)); commit(); };
CHG["meal-note"] = (el) => { const s = C.mealAt(mealPlan(true), el.dataset.d, el.dataset.m); s.note = el.value.trim(); commit(); };
ACT["meal-copy"] = () => {
  const ws = mealWeek(), prev = S.meals[C.addDays(ws, -7)];
  if (!prev || !prev.slots.length) { toast("Last week has nothing planned."); return; }
  undoable("Copied last week's plan.", () => { const plan = mealPlan(true); for (const s of prev.slots) { const r = S.recipes.find((x) => x.id === s.recipeId); C.putMeal(plan, C.addDays(s.date, 7), s.meal, r || null, s.servings, s.note); } });
};
ACT["meal-clear"] = () => undoable("Cleared the week.", () => { mealPlan(true).slots = []; });
ACT["meal-to-list"] = (b) => {
  const l = targetList(field(b, "m-to").value); ui.meals.to = l.id;
  const r = C.addMealShopping(mealPlan(true), mealWeek(), S.recipes, l, S.pantry, brain()); C.touch(l); commit();
  toast(`"${l.title}": ${r.added} added, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped (in the pantry)` : ""}.`);
};

// ======================================================== CHORES
VIEWS.chores = () => {
  const u = ui.chores;
  if (!S.charts.find((c) => c.id === u.chart)) u.chart = S.charts[0]?.id ?? null;
  const ch = S.charts.find((c) => c.id === u.chart);
  if (!ch) return `<div class="empty">No chore chart yet.</div><button class="b go" data-a="new-chart">Start a chore chart</button>`;
  const t = T(), ws = C.addDays(C.weekStart(t), u.week * 7), occ = C.choreWeek(ch, ws), streak = C.choreStreak(ch, t);
  let o = `<div class="row">${S.charts.length > 1 ? `<span class="tabs-mini">${S.charts.map((c) => `<button class="b sm" data-a="pick-chart" data-id="${h(c.id)}" aria-pressed="${c.id === ch.id}">${h(c.title)}</button>`).join("")}</span>` : ""}
    <input class="grow big-title" type="text" value="${h(ch.title)}" data-c="chart-title" aria-label="Chart name"><button class="b sm" data-a="new-chart">+ New chart</button></div>
    <div class="week-nav" style="margin-top:6px"><button class="b ic" data-a="chore-week" data-dir="-1" aria-label="Previous week">‹</button><strong>Week of ${h(C.shortDate(ws))}</strong><button class="b ic" data-a="chore-week" data-dir="1" aria-label="Next week">›</button>
    ${u.week ? '<button class="b sm" data-a="chore-week" data-dir="0">This week</button>' : ""}<span class="grow"></span>${streak ? `<span class="chip">${streak} day${streak > 1 ? "s" : ""} in a row, everything done</span>` : ""}</div>
    <div class="row" style="margin-bottom:8px">${C.choreSummary(ch, ws).map((s) => { const m = memberOf(ch, s.memberId); return `<span class="chip"><i class="dot" style="background:${h(m?.color || "#9aa0ad")}"></i>${h(m?.name || "Anyone")} ${s.done}/${s.due}</span>`; }).join("")}</div>`;
  const live = ch.chores.filter((c) => !c.archived);
  if (!live.length) o += '<div class="empty">No chores yet. Add people and chores below.</div>';
  else {
    o += `<table class="chore-table"><tr><th>Chore</th>${[0, 1, 2, 3, 4, 5, 6].map((d) => `<th class="${C.addDays(ws, d) === t ? "today" : ""}">${C.DAY_NAMES[d].slice(0, 3)}</th>`).join("")}</tr>`;
    for (const c of live) {
      const mine = occ.filter((x) => x.chore.id === c.id), who = mine[0] ? memberOf(ch, mine[0].memberId) : memberOf(ch, c.memberId);
      o += `<tr><td>${h(c.name)}<div class="small muted">${c.rotation.length ? "takes turns" + (who ? `: ${h(who.name)} this week` : "") : who ? h(who.name) : "anyone"}${c.everyWeeks > 1 ? ` · every ${c.everyWeeks} weeks` : ""}</div></td>`;
      for (let d = 0; d < 7; d++) {
        const x = mine.find((y) => y.date === C.addDays(ws, d)), m = x && memberOf(ch, x.memberId);
        o += `<td>${x ? `<button class="tick${x.done ? " done" : ""}" style="--who:${h(m?.color || "#2f6f5e")}" data-a="chore-toggle" data-key="${h(x.key)}" aria-pressed="${x.done}" title="${h(c.name)}${m ? " · " + h(m.name) : ""} · ${h(C.shortDate(x.date))}" aria-label="${h(c.name)} on ${h(C.shortDate(x.date))}">${x.done ? "✓" : `<span style="color:${h(m?.color || "#8c8471")}">${h((m?.name || "·")[0])}</span>`}</button>` : ""}</td>`;
      }
      o += "</tr>";
    }
    o += "</table>";
  }
  o += `<details ${u.manage || !live.length ? "open" : ""} data-c="chore-manage" style="margin-top:12px"><summary class="b sm" style="display:inline-flex">People and chores</summary><div class="cols2" style="margin-top:10px">
    <div><div class="side-h">People</div>${ch.members.map((m) => `<div class="row" style="margin:3px 0"><input type="color" value="${h(m.color)}" data-c="member-color" data-id="${h(m.id)}" style="width:30px;height:26px;padding:0;border:1px solid var(--line)" aria-label="Colour"><input class="grow" type="text" value="${h(m.name)}" data-c="member-name" data-id="${h(m.id)}" aria-label="Name"><button class="b ic sm del" data-a="member-del" data-id="${h(m.id)}" aria-label="Remove ${h(m.name)}">×</button></div>`).join("")}
      <div class="row" style="margin-top:6px"><input class="grow" type="text" data-f="member" data-fk="member" data-enter="member-add" placeholder="Add a person…" aria-label="Person"><button class="b sm" data-a="member-add">Add</button></div></div>
    <div><div class="side-h">Add a chore</div><div class="stack"><input type="text" data-f="c-name" data-fk="c-name" placeholder="e.g. Take the bins out" aria-label="Chore">
      <div class="row"><label class="lbl grow"><span>Who</span><select data-f="c-who">${opt("", "Anyone", "")}${ch.members.map((m) => opt(m.id, m.name, "")).join("")}${ch.members.length > 1 ? opt("__turns", "Take turns (everyone)", "") : ""}</select></label>
      <label class="lbl"><span>How often</span><select data-f="c-every">${[1, 2, 3, 4].map((n) => opt(n, n === 1 ? "Every week" : `Every ${n} weeks`, 1)).join("")}</select></label></div>
      <div class="daypick" role="group" aria-label="Days">${C.DAY_NAMES.map((d, i) => `<label><input type="checkbox" data-f="c-day" value="${i}">${d.slice(0, 2)}</label>`).join("")}</div>
      <div><button class="b go" data-a="chore-add">Add chore</button></div></div>
      ${live.length ? `<div class="side-h">Chores</div><ul class="ticks">${live.map((c) => `<li><span class="grow">${h(c.name)} <span class="note-line">${c.days.map((d) => C.DAY_NAMES[d].slice(0, 2)).join(" ")}</span></span><button class="b sm del" data-a="chore-archive" data-id="${h(c.id)}">Remove</button></li>`).join("")}</ul>` : ""}</div></div></details>
    <div class="foot"><span class="grow"></span><button class="b sm" data-a="chore-export" data-k="csv">CSV</button><button class="b sm" data-a="chore-export" data-k="print">Print</button><button class="b sm" data-a="chore-export" data-k="blank">Print blank chart</button>${S.charts.length > 1 ? '<button class="b sm del" data-a="del-chart">Delete chart</button>' : ""}</div>`;
  return o;
};
const curChart = () => S.charts.find((c) => c.id === ui.chores.chart);
layer.addEventListener("toggle", (e) => { if (e.target.matches('[data-c="chore-manage"]')) ui.chores.manage = e.target.open; }, true);
ACT["new-chart"] = () => { const c = C.newChart(S.charts.length ? "Another chart" : "House chores"); S.charts.push(c); ui.chores.chart = c.id; ui.chores.manage = true; commit(); };
ACT["pick-chart"] = (b) => { ui.chores.chart = b.dataset.id; paint("chores"); };
CHG["chart-title"] = (el) => { const c = curChart(); c.title = el.value.trim() || "Chores"; C.touch(c); commit(); };
ACT["chore-week"] = (b) => { ui.chores.week = Number(b.dataset.dir) === 0 ? 0 : ui.chores.week + Number(b.dataset.dir); paint("chores"); };
ACT["chore-toggle"] = (b) => { const ch = curChart(), o = C.choreWeek(ch, b.dataset.key.split("@")[1]).find((x) => x.key === b.dataset.key); if (o) C.toggleChore(ch, o); C.touch(ch); commit(); };
ACT["member-add"] = (b) => { const v = field(b, "member").value.trim(); if (!v) return; C.addMember(curChart(), v); C.touch(curChart()); commit(); els.get("chores")?.querySelector('[data-fk="member"]')?.focus(); };
CHG["member-name"] = (el) => { const m = memberOf(curChart(), el.dataset.id); m.name = el.value.trim() || m.name; C.touch(curChart()); commit(); };
CHG["member-color"] = (el) => { memberOf(curChart(), el.dataset.id).color = el.value; C.touch(curChart()); commit(); };
ACT["member-del"] = (b) => {
  const ch = curChart(), m = memberOf(ch, b.dataset.id);
  undoable(`Removed ${m.name}.`, () => { ch.members = ch.members.filter((x) => x !== m); for (const c of ch.chores) { if (c.memberId === m.id) c.memberId = ""; c.rotation = c.rotation.filter((x) => x !== m.id); } C.touch(ch); });
};
ACT["chore-add"] = (b) => {
  const ch = curChart(), name = field(b, "c-name").value.trim();
  const days = $$('[data-f="c-day"]', win(b)).filter((x) => x.checked).map((x) => Number(x.value));
  if (!name) { field(b, "c-name").focus(); toast("Give the chore a name."); return; }
  if (!days.length) { toast("Pick at least one day."); return; }
  const who = field(b, "c-who").value;
  C.addChore(ch, name, who === "__turns" ? "" : who, days, C.addDays(C.weekStart(T()), ui.chores.week * 7), Number(field(b, "c-every").value), who === "__turns" ? ch.members.map((m) => m.id) : []);
  C.touch(ch); commit(); toast(`Added "${name}".`);
};
ACT["chore-archive"] = (b) => { const ch = curChart(), c = ch.chores.find((x) => x.id === b.dataset.id); undoable(`Removed "${c.name}" (its history is kept).`, () => { c.archived = true; C.touch(ch); }); };
ACT["chore-export"] = (b) => { const ch = curChart(), ws = C.addDays(C.weekStart(T()), ui.chores.week * 7); if (b.dataset.k === "csv") download(slug(ch.title) + ".csv", C.choreCsv(ch, ws), "text/csv"); else printPage(C.chorePrint(ch, ws, b.dataset.k === "blank")); };
ACT["del-chart"] = () => { const ch = curChart(); undoable(`Deleted "${ch.title}".`, () => { S.charts = S.charts.filter((x) => x !== ch); ui.chores.chart = null; }); };

// ======================================================== CALENDAR
VIEWS.calendar = () => {
  const u = ui.calendar, t = T(), [y, m] = u.ym.split("-").map(Number), first = `${u.ym}-01`, start = C.weekStart(first);
  let o = `<div class="cal-wrap"><div><div class="week-nav"><button class="b ic" data-a="cal-month" data-dir="-1" aria-label="Previous month">‹</button><strong>${C.MONTH_NAMES[m - 1]} ${y}</strong><button class="b ic" data-a="cal-month" data-dir="1" aria-label="Next month">›</button>
    <button class="b sm" data-a="cal-today">Today</button><span class="tabs-mini"><button class="b sm" data-a="cal-view" data-v="month" aria-pressed="${u.view === "month"}">Month</button><button class="b sm" data-a="cal-view" data-v="agenda" aria-pressed="${u.view === "agenda"}">Agenda</button></span>
    <span class="grow"></span><label class="b sm">Import .ics<input type="file" accept=".ics,text/calendar" data-c="ics-import" hidden></label><button class="b sm" data-a="ics-export" ${S.events.length ? "" : "disabled"}>Export .ics</button></div>`;
  const vx = F.dueByDate(S, start, C.addDays(start, 41), t), vxOn = (d) => vx.get(d) || [];
  const vxRow = (x) => `<button class="ev-row vx${x.late ? " late" : ""}" data-a="go-app" data-app="${x.app}">${icon(x.app)}<span class="grow">${h(x.title)}</span>${x.late ? '<span class="small late-t">overdue</span>' : ""}</button>`;
  if (u.view === "month") {
    o += `<div class="month">${C.DAY_NAMES.map((d) => `<div class="dn">${d.slice(0, 3)}</div>`).join("")}`;
    for (let i = 0; i < 42; i++) {
      const d = C.addDays(start, i); if (i === 35 && d.slice(0, 7) !== u.ym) break;
      const evs = C.eventsOn(S.events, d), more = vxOn(d);
      o += `<button class="day${d.slice(0, 7) !== u.ym ? " out" : ""}${d === t ? " today" : ""}${d === u.sel ? " sel" : ""}" data-a="cal-day" data-d="${d}" aria-label="${h(C.longDate(d))}${evs.length ? `, ${evs.length} event${evs.length > 1 ? "s" : ""}` : ""}${more.length ? `, ${more.length} due from your apps` : ""}"><span class="n">${Number(d.slice(8))}</span>
        ${evs.slice(0, 3).map((e) => `<span class="ev" style="--c:${C.colourHex(e.color)}">${e.time ? e.time + " " : ""}${h(e.title)}</span>`).join("")}${more.slice(0, Math.max(0, 3 - evs.length)).map((x) => `<span class="ev vx">${h(x.title)}</span>`).join("")}${evs.length + more.length > 3 ? `<span class="more">+${evs.length + more.length - 3} more</span>` : ""}</button>`;
    }
    o += "</div>";
  } else {
    let any = false; const agenda = F.dueByDate(S, t, C.addDays(t, 59), t);
    for (let i = 0; i < 60; i++) {
      const d = C.addDays(t, i), evs = C.eventsOn(S.events, d), more = agenda.get(d) || []; if (!evs.length && !more.length) continue; any = true;
      o += `<div class="agenda-day"><h4>${h(i === 0 ? "Today" : i === 1 ? "Tomorrow" : C.longDate(d))}</h4>${evs.map((e) => `<button class="ev-row" style="--c:${C.colourHex(e.color)}" data-a="cal-edit" data-id="${h(e.id)}" data-d="${d}"><span class="t">${e.time || "all day"}</span><span>${h(e.title)}</span></button>`).join("")}${more.map(vxRow).join("")}</div>`;
    }
    if (!any) o += '<div class="empty">Nothing in the next 60 days.</div>';
  }
  o += "</div><div>";
  const e = S.events.find((x) => x.id === u.edit);
  if (e) {
    o += `<div class="stack"><div class="side-h">${e.title ? "Edit event" : "New event"}</div>
      <input type="text" value="${h(e.title)}" data-c="ev" data-k="title" data-fk="ev-title" placeholder="What is it?" aria-label="Title">
      <div class="row"><label class="lbl grow"><span>Date</span><input type="date" value="${e.date}" data-c="ev" data-k="date"></label><label class="lbl grow"><span>Time (blank = all day)</span><input type="time" value="${e.time}" data-c="ev" data-k="time"></label></div>
      <label class="lbl"><span>Last day (for events over several days)</span><input type="date" value="${e.endDate}" min="${e.date}" data-c="ev" data-k="endDate"></label>
      <div class="row"><label class="lbl grow"><span>Repeats</span><select data-c="ev" data-k="repeat">${C.REPEATS.map((r) => opt(r, r === "none" ? "Doesn't repeat" : r[0].toUpperCase() + r.slice(1), e.repeat)).join("")}</select></label>
      <label class="lbl grow"><span>Colour</span><select data-c="ev" data-k="color">${C.COLOURS.map((c) => opt(c[0], c[1], e.color)).join("")}</select></label></div>
      <label class="lbl"><span>Reminder</span><select data-c="ev" data-k="remind">${[[-1, "None"], [0, e.time ? "At the time" : "At 9:00 that day"], [10, "10 minutes before"], [30, "30 minutes before"], [60, "1 hour before"], [1440, "A day before"]].map(([v, l]) => opt(v, l, e.remind)).join("")}</select></label>
      <label class="lbl"><span>Notes</span><textarea rows="3" data-c="ev" data-k="notes">${h(e.notes)}</textarea></label>
      <div class="row"><button class="b go" data-a="ev-close">Done</button><span class="grow"></span><button class="b del" data-a="ev-del">Delete</button></div></div>`;
  } else {
    const evs = C.eventsOn(S.events, u.sel);
    const vsel = F.dueItems(S, u.sel, u.sel, t).filter((x) => x.date === u.sel);
    o += `<div class="side-h">${h(u.sel === t ? "Today" : C.longDate(u.sel))}</div>${vsel.length ? `<div class="small muted" style="margin:0 0 3px">From your apps</div>${vsel.map(vxRow).join("")}<div class="small muted" style="margin:6px 0 3px">Events</div>` : ""}${evs.map((x) => `<button class="ev-row" style="--c:${C.colourHex(x.color)}" data-a="cal-edit" data-id="${h(x.id)}" data-d="${u.sel}"><span class="t">${x.time || "all day"}</span><span>${h(x.title)}${x.repeat !== "none" ? ` <span class="note-line">${x.repeat}</span>` : ""}</span></button>`).join("") || '<div class="empty">Nothing on.</div>'}
      <div style="margin-top:8px"><button class="b go" data-a="ev-new">+ New event</button></div>`;
  }
  return o + "</div></div>";
};
const curEvent = () => S.events.find((x) => x.id === ui.calendar.edit);
ACT["cal-month"] = (b) => { const [y, m] = ui.calendar.ym.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + Number(b.dataset.dir), 1)); ui.calendar.ym = C.D(d.getTime()).slice(0, 7); paint("calendar"); };
ACT["cal-today"] = () => { Object.assign(ui.calendar, { ym: T().slice(0, 7), sel: T(), edit: null }); paint("calendar"); };
ACT["cal-view"] = (b) => { ui.calendar.view = b.dataset.v; paint("calendar"); };
/** A new event left without a name is dropped when you move on. */
function dropBlank() { const n = S.events.length; S.events = S.events.filter((e) => e.title); if (S.events.length !== n) save(); }
ACT["cal-day"] = (b) => { dropBlank(); ui.calendar.sel = b.dataset.d; ui.calendar.edit = null; paintAll(); };
ACT["cal-edit"] = (b) => { dropBlank(); ui.calendar.sel = b.dataset.d; ui.calendar.edit = b.dataset.id; paintAll(); };
ACT["ev-new"] = () => { const e = C.newEvent("", ui.calendar.sel); S.events.push(e); ui.calendar.edit = e.id; commit(); els.get("calendar")?.querySelector('[data-fk="ev-title"]')?.focus(); };
CHG.ev = (el) => {
  const e = curEvent(), k = el.dataset.k;
  if (k === "remind") e.remind = Number(el.value);
  else if (k === "date") { if (!el.value) return; const span = C.spanDays(e); e.date = el.value; if (e.endDate) e.endDate = C.addDays(e.date, span); ui.calendar.sel = e.date; ui.calendar.ym = e.date.slice(0, 7); }
  else if (k === "endDate") e.endDate = el.value && el.value > e.date ? el.value : "";
  else e[k] = k === "title" ? el.value.trim() : el.value;
  for (const key of Object.keys(S.rung)) if (key.startsWith(e.id + "@")) delete S.rung[key];   // a changed time rings again
  C.touch(e); commit();
};
ACT["ev-close"] = () => { const e = curEvent(); if (e && !e.title) S.events = S.events.filter((x) => x !== e); ui.calendar.edit = null; commit(); };
ACT["ev-del"] = () => { const e = curEvent(); undoable(`Deleted "${e.title || "event"}".`, () => { S.events = S.events.filter((x) => x !== e); ui.calendar.edit = null; }); };
ACT["ics-export"] = () => download("calendar.ics", C.toIcs(S.events), "text/calendar");
CHG["ics-import"] = async (el) => {
  const f = el.files[0]; if (!f) return;
  const got = C.parseIcs(await f.text()), have = new Set(S.events.map((e) => e.uidRef).filter(Boolean));
  const fresh = got.filter((e) => !e.uidRef || !have.has(e.uidRef));
  undoable(`Imported ${fresh.length} event${fresh.length === 1 ? "" : "s"}${got.length > fresh.length ? ` (${got.length - fresh.length} already here)` : ""}.`, () => { S.events.push(...fresh); });
  el.value = "";
};

// ======================================================== TIMERS
VIEWS.timers = () => {
  const f = S.focus, ft = S.timers.find((x) => x.kind === "focus" || x.kind === "break"), now = Date.now(), t = T();
  const r = ft ? C.remaining(ft, now) : f.workMin * 60, p = ft ? 1 - r / Math.max(1, ft.duration) : 0;
  const label = !ft ? "Ready to focus" : ft.kind === "focus" ? (ft.state === "paused" ? "Focus (paused)" : "Focus") : ft.name;
  const days = [...Array(7)].map((_, i) => C.focusDay(f, C.addDays(t, i - 6))), most = Math.max(1, ...days.map((d) => d.minutes));
  let o = `<div class="focus"><div class="dial${ft?.kind === "break" ? " break" : ""}" style="--p:${p}"><div><div><div class="clk"${ft ? ` data-live="${h(ft.id)}"` : ""}>${C.clock(r)}</div><div class="lab">${h(label)}</div></div></div></div>
    <div class="stack"><div class="row">${!ft ? '<button class="b go" data-a="focus-start">Start focusing</button>' : ft.state === "running" ? '<button class="b" data-a="focus-pause">Pause</button>' : '<button class="b go" data-a="focus-resume">Resume</button>'}
      ${ft ? `<button class="b" data-a="focus-skip">${ft.kind === "focus" ? "Finish early" : "Skip break"}</button><button class="b del" data-a="focus-stop">Stop</button>` : ""}</div>
      <div class="row small"><label class="lbl"><span>Focus</span><input type="number" min="1" max="180" value="${f.workMin}" data-c="focus-set" data-k="workMin" style="width:64px"></label><label class="lbl"><span>Short break</span><input type="number" min="1" max="60" value="${f.shortMin}" data-c="focus-set" data-k="shortMin" style="width:64px"></label>
      <label class="lbl"><span>Long break</span><input type="number" min="1" max="90" value="${f.longMin}" data-c="focus-set" data-k="longMin" style="width:64px"></label><label class="lbl"><span>Long every</span><input type="number" min="0" max="12" value="${f.longEvery}" data-c="focus-set" data-k="longEvery" style="width:64px"></label></div>
      <label class="check"><input type="checkbox" ${f.autoNext ? "checked" : ""} data-c="focus-auto"> Start the break by itself</label>
      <div class="row small"><span class="chip">${C.focusDay(f, t).sessions} today</span><span class="chip">${C.focusStreak(f, t)}-day streak</span><span class="chip">${f.days.reduce((a, d) => a + d.sessions, 0)} in all</span></div>
      <div class="bars" aria-label="Focus minutes, last 7 days">${days.map((d) => `<div title="${h(C.shortDate(d.date))}: ${d.minutes} min"><i style="height:${Math.round((d.minutes / most) * 40)}px"></i>${C.DAY_NAMES[C.dow(d.date)].slice(0, 1)}</div>`).join("")}</div></div></div>
    <div class="side-h" style="margin-top:16px">Timers</div>`;
  const ts = S.timers.filter((x) => !x.kind);
  o += ts.map((x) => `<div class="timer-row ${x.state}"><div><input type="text" value="${h(x.name)}" data-c="timer-name" data-id="${h(x.id)}" style="border-color:transparent;background:transparent;font-weight:600" aria-label="Timer name"><div class="small muted">${C.clock(x.duration)}${x.repeat ? " · repeats" : ""}${x.state === "done" ? " · done" : ""}</div></div>
    <div class="clk" data-live="${h(x.id)}">${C.clock(C.remaining(x, now))}</div>
    <div class="row">${x.state === "running" ? `<button class="b sm" data-a="timer-pause" data-id="${h(x.id)}">Pause</button>` : `<button class="b sm go" data-a="timer-start" data-id="${h(x.id)}">${x.state === "paused" ? "Resume" : "Start"}</button>`}
      <button class="b sm" data-a="timer-reset" data-id="${h(x.id)}">Reset</button><button class="b ic sm" data-a="timer-repeat" data-id="${h(x.id)}" aria-pressed="${x.repeat}" title="Repeat" aria-label="Repeat">↻</button><button class="b ic sm del" data-a="timer-del" data-id="${h(x.id)}" aria-label="Delete">×</button></div></div>`).join("") || '<div class="empty">No timers.</div>';
  o += `<div class="row" style="margin-top:10px"><input class="grow" type="text" data-f="t-name" data-fk="t-name" data-enter="timer-add" placeholder="Name (eggs, laundry…)" aria-label="Timer name">
    <input type="number" min="0" max="1440" step="1" value="5" data-f="t-min" data-enter="timer-add" style="width:70px" aria-label="Minutes"><span class="small muted">min</span><button class="b go" data-a="timer-add">Add and start</button></div>
    <div class="row" style="margin-top:6px">${[["Tea", 4], ["Soft egg", 6], ["Pasta", 10], ["Rice", 18], ["Laundry", 45]].map(([n, m]) => `<button class="b sm" data-a="quick-timer" data-name="${n}" data-min="${m}">${n} ${m}</button>`).join("")}</div>`;
  return o;
};
const timer = (id) => S.timers.find((x) => x.id === id);
ACT["focus-start"] = () => { C.startTimer(C.addTimer(S.timers, "Focus", S.focus.workMin * 60, false, "focus")); commit(); };
ACT["focus-pause"] = () => { C.pauseTimer(S.timers.find((x) => x.kind)); commit(); };
ACT["focus-resume"] = () => { C.startTimer(S.timers.find((x) => x.kind)); commit(); };
ACT["focus-skip"] = () => { const t = S.timers.find((x) => x.kind); if (t.kind === "focus") { t.duration = Math.max(60, t.duration - C.remaining(t)); } t.state = "running"; t.end = Date.now() - 1; tick(); };
ACT["focus-stop"] = () => { S.timers = S.timers.filter((x) => !x.kind); commit(); };
CHG["focus-set"] = (el) => { S.focus[el.dataset.k] = Math.max(el.dataset.k === "longEvery" ? 0 : 1, Math.round(Number(el.value) || 0)); commit(); };
CHG["focus-auto"] = (el) => { S.focus.autoNext = el.checked; commit(); };
CHG["timer-name"] = (el) => { timer(el.dataset.id).name = el.value.trim() || "Timer"; commit(); };
ACT["timer-start"] = (b) => { C.startTimer(timer(b.dataset.id)); commit(); };
ACT["timer-pause"] = (b) => { C.pauseTimer(timer(b.dataset.id)); commit(); };
ACT["timer-reset"] = (b) => { C.resetTimer(timer(b.dataset.id)); commit(); };
ACT["timer-repeat"] = (b) => { const t = timer(b.dataset.id); t.repeat = !t.repeat; commit(); };
ACT["timer-del"] = (b) => { const t = timer(b.dataset.id); undoable(`Deleted the ${t.name} timer.`, () => { S.timers = S.timers.filter((x) => x !== t); }); };
ACT["timer-add"] = (b) => {
  const mins = Number(field(b, "t-min").value); if (!(mins > 0)) { toast("How many minutes?"); return; }
  C.startTimer(C.addTimer(S.timers, field(b, "t-name").value, mins * 60)); commit();
};

// ======================================================== NOTES
VIEWS.notes = () => {
  const u = ui.notes;
  if (!S.notes.find((n) => n.id === u.id)) u.id = S.notes[0]?.id ?? null;
  const sorted = [...S.notes].sort((a, b) => (b.pinned - a.pinned) || String(b.modified).localeCompare(String(a.modified)));
  const aside = `<button class="b sm go" data-a="note-new" style="margin-bottom:6px">+ New note</button>${sorted.map((n) => { const p = C.checkProgress(n.text); return `<button class="pick${n.id === u.id ? " on" : ""}" data-a="note-pick" data-id="${h(n.id)}">${n.pinned ? "📌 " : ""}${h(n.title || "Untitled")}${p.all ? `<small>${p.done}/${p.all}</small>` : ""}</button>`; }).join("") || '<div class="empty small">No notes yet.</div>'}
    ${S.notes.length ? '<button class="b sm" data-a="notes-export" style="margin-top:8px">Export all (Markdown)</button>' : ""}`;
  const n = S.notes.find((x) => x.id === u.id);
  if (!n) return { split: true, aside, main: '<div class="empty">Write something down: <button class="b go" data-a="note-new">+ New note</button></div>' };
  const open = C.openItems(n.text).length;
  let main = `<div class="row"><input class="grow big-title" type="text" value="${h(n.title)}" data-c="note-title" placeholder="Title" aria-label="Note title">
    <span class="tabs-mini"><button class="b sm" data-a="note-mode" data-v="read" aria-pressed="${!u.edit}">Read</button><button class="b sm" data-a="note-mode" data-v="edit" aria-pressed="${u.edit}">Edit</button></span>
    <button class="b sm" data-a="note-pin" aria-pressed="${!!n.pinned}">${n.pinned ? "Pinned" : "Pin"}</button></div>`;
  if (u.edit) main += `<textarea class="note-edit" data-i="note-text" data-fk="note-text" rows="14" aria-label="Note text" placeholder="[ ] a checklist line&#10;# a heading&#10;**bold** and _italic_">${h(n.text)}</textarea>`;
  else {
    const lines = n.text.replace(/\r/g, "").split("\n");
    main += `<div class="note-read" style="margin-top:8px">${n.text.trim() ? lines.map((l, i) => { const c = C.isCheck(l); return c ? `<label class="${c.done ? "done" : ""}"><input type="checkbox" ${c.done ? "checked" : ""} data-c="note-check" data-line="${i}"><span>${C.noteHtml(c.text)}</span></label>` : `<p>${C.noteHtml(l)}</p>`; }).join("") : '<p class="empty">Empty. Click Edit to write.</p>'}</div>`;
  }
  main += `<div class="foot">${open ? `<button class="b" data-a="note-to-list">Send ${open} open item${open > 1 ? "s" : ""} to</button><select style="width:auto" data-f="n-to" aria-label="List">${listOptions(u.to)}</select>` : '<span class="muted small">Checklist lines or bullets can go to a shopping list.</span>'}<span class="grow"></span><button class="b sm del" data-a="note-del">Delete note</button></div>`;
  return { split: true, aside, main };
};
const curNote = () => S.notes.find((n) => n.id === ui.notes.id);
let noteSave;
ACT["note-new"] = () => { const n = C.newRecord("note", "", { text: "", pinned: false }); S.notes.push(n); Object.assign(ui.notes, { id: n.id, edit: true }); commit(); els.get("notes")?.querySelector('[data-c="note-title"]')?.focus(); };
ACT["note-pick"] = (b) => { ui.notes.id = b.dataset.id; ui.notes.edit = false; paint("notes"); };
ACT["note-mode"] = (b) => { ui.notes.edit = b.dataset.v === "edit"; commit(); };
ACT["note-pin"] = () => { const n = curNote(); n.pinned = !n.pinned; C.touch(n); commit(); };
CHG["note-title"] = (el) => { const n = curNote(); n.title = el.value.trim(); C.touch(n); commit(); };
INP["note-text"] = (el) => { const n = curNote(); n.text = el.value; C.touch(n); clearTimeout(noteSave); noteSave = setTimeout(() => { save(); for (const w of wins) if (w.app !== "notes") paint(w.app); }, 500); };
CHG["note-check"] = (el) => { const n = curNote(); n.text = C.toggleCheck(n.text, Number(el.dataset.line)); C.touch(n); commit(); };
ACT["note-to-list"] = (b) => {
  const n = curNote(), l = targetList(field(b, "n-to").value); ui.notes.to = l.id; const br = brain();
  const items = C.openItems(n.text); for (const it of items) { const q = C.quickGrocery(it); C.addEntry(l, q.title, q.qty, q.unit, br.category(q.title)).notes = "from " + (n.title || "a note"); }
  C.touch(l); commit(); toast(`Sent ${items.length} item${items.length > 1 ? "s" : ""} to "${l.title}".`);
};
ACT["note-del"] = () => { const n = curNote(); undoable(`Deleted "${n.title || "note"}".`, () => { S.notes = S.notes.filter((x) => x !== n); }); };
ACT["notes-export"] = () => download("notes.md", C.notesMarkdown(S.notes), "text/markdown");

// ======================================================== CALCULATOR
VIEWS.calc = () => {
  const u = ui.calc, keys = ["C", "(", ")", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "^", "="];
  return `<div class="calc"><div><input class="screen" type="text" value="${h(u.expr)}" data-i="calc-expr" data-enter="calc-eq" data-fk="calc" inputmode="decimal" autocomplete="off" aria-label="Sum">
    <div class="calc-err" data-calc-out aria-live="polite"></div>
    <div class="keys">${keys.map((k) => `<button class="b${k === "=" ? " go" : ""}" data-a="calc-key" data-k="${k}">${k}</button>`).join("")}</div></div>
    <div><div class="side-h">Tape</div><div class="tape" data-keep-scroll>${u.tape.map((x) => `<button data-a="calc-use" data-v="${h(x.v)}" title="Use this answer">${h(x.e)} = <b>${h(x.v)}</b></button>`).join("") || '<span class="muted">Answers are listed here.</span>'}</div>
    ${u.tape.length ? '<button class="b sm" data-a="calc-clear" style="margin-top:6px">Clear the tape</button>' : ""}</div></div>`;
};
const calcIn = () => els.get("calc")?.querySelector('[data-fk="calc"]');
function calcPreview() { const out = els.get("calc")?.querySelector("[data-calc-out]"); if (!out) return; const r = ui.calc.expr.trim() ? C.calc(ui.calc.expr.replace(/−/g, "-")) : {}; out.textContent = r.value !== undefined ? "= " + C.formatNumber(r.value) : ""; }
INP["calc-expr"] = (el) => { ui.calc.expr = el.value; calcPreview(); };
ACT["calc-eq"] = () => {
  const r = C.calc(ui.calc.expr.replace(/−/g, "-")), out = els.get("calc").querySelector("[data-calc-out]");
  if (r.error) { out.textContent = r.error; return; }
  const v = C.formatNumber(r.value); ui.calc.tape.unshift({ e: ui.calc.expr, v }); ui.calc.tape = ui.calc.tape.slice(0, 40); ui.calc.expr = v; paint("calc"); calcIn()?.focus();
};
ACT["calc-key"] = (b) => {
  const k = b.dataset.k;
  if (k === "=") return ACT["calc-eq"]();
  ui.calc.expr = k === "C" ? "" : ui.calc.expr + k;
  const i = calcIn(); i.value = ui.calc.expr; calcPreview(); i.focus();
};
ACT["calc-use"] = (b) => { ui.calc.expr += b.dataset.v; paint("calc"); calcIn()?.focus(); };
ACT["calc-clear"] = () => { ui.calc.tape = []; paint("calc"); };

// ======================================================== SETTINGS
VIEWS.settings = () => {
  const s = S.settings, n = S.lists.length + S.recipes.length + S.events.length + S.notes.length + S.charts.length + S.tasks.length + S.home.assets.length + S.money.tx.length + S.pets.pets.length;
  const perm = "Notification" in window ? Notification.permission : "unsupported";
  return `<div class="set-sec"><h3>Wallpaper</h3><div class="walls">${[["meadow", "Meadow"], ["dusk", "Dusk"], ["paper", "Paper"], ["night", "Night"]].map(([id, l]) => `<button class="wall-swatch sw-${id}" data-a="wall" data-v="${id}" aria-pressed="${s.wallpaper === id}"><span>${l}</span></button>`).join("")}</div></div>
    <div class="set-sec"><h3>Alarm sound</h3><div class="row"><select style="width:auto" data-c="set" data-k="sound">${[["chime", "Chime"], ["bell", "Bell"], ["soft", "Soft"], ["kitchen", "Kitchen timer"], ["none", "Silent"]].map(([v, l]) => opt(v, l, s.sound)).join("")}</select>
      <label class="row small" style="gap:6px">Volume <input type="range" min="0" max="1" step="0.05" value="${s.volume}" data-c="set" data-k="volume" style="width:140px"></label><button class="b sm" data-a="test-sound">Test</button></div>
      <label class="check"><input type="checkbox" ${s.notify && perm === "granted" ? "checked" : ""} data-c="notify" ${perm === "unsupported" || perm === "denied" ? "disabled" : ""}> Also show a browser notification when this tab is in the background${perm === "denied" ? " (blocked in this browser's settings)" : ""}</label>
      <p class="small muted" style="margin:0">Timers and reminders only ring while this page is open somewhere.</p></div>
    <div class="set-sec"><h3>Motion</h3><label class="check"><input type="checkbox" ${s.motion ? "checked" : ""} data-c="set" data-k="motion"> Windows open with a short, gentle zoom</label></div>
    <div class="set-sec"><h3>Your data</h3><p class="small" style="margin:0 0 6px">${n} lists, recipes, events, notes, charts, tasks, things, money entries and pets (and the garden) are kept in this browser on this computer. Nothing is uploaded. Clearing the browser's site data erases them, so save a backup now and then.</p>
      <div class="row"><button class="b go" data-a="backup-save">Save a backup</button><label class="b">Load a backup (merge)<input type="file" accept=".json,application/json" data-c="backup-load" data-k="merge" hidden></label><label class="b">Replace with a backup<input type="file" accept=".json,application/json" data-c="backup-load" data-k="replace" hidden></label></div>
      <div class="row" style="margin-top:8px"><button class="b" data-a="demo">Load the sample household</button><button class="b del" data-a="wipe">Clear everything</button></div></div>
    <div class="set-sec"><h3>About</h3><p class="small muted" style="margin:0">Real World Terminal v0.2 (backup format ${C.VERSION}) is free and open source (MIT), from <a href="/" data-home>Ignis27 Studios</a>. It grew out of the life tools inside the studio's game launcher. <a href="https://github.com/Lschafer27/ignis27-tools/tree/main/real-world-terminal">Source</a></p></div>`;
};
ACT.wall = (b) => { S.settings.wallpaper = b.dataset.v; commit(); };
CHG.set = (el) => { const k = el.dataset.k; S.settings[k] = el.type === "checkbox" ? el.checked : k === "volume" ? Number(el.value) : el.value; commit(); if (k === "sound" || k === "volume") ring(); };
ACT["test-sound"] = () => ring();
CHG.notify = async (el) => {
  if (el.checked && Notification.permission !== "granted") { const p = await Notification.requestPermission(); el.checked = p === "granted"; }
  S.settings.notify = el.checked; commit();
};
ACT["backup-save"] = () => download(`real-world-terminal-${T()}.json`, JSON.stringify(S, null, 1), "application/json");
CHG["backup-load"] = async (el) => {
  const f = el.files[0]; el.value = ""; if (!f) return;
  let raw; try { raw = JSON.parse(await f.text()); } catch { toast("That file isn't a backup (it isn't JSON)."); return; }
  if (!raw || raw.format !== "real-world-terminal") { toast("That file isn't a Real World Terminal backup."); return; }
  if (Number(raw.version) > C.VERSION) { toast(`That backup is from a newer Real World Terminal (format ${raw.version}); this one reads up to ${C.VERSION}.`); return; }
  if (el.dataset.k === "replace") undoable("Replaced everything with the backup.", () => { S = C.normalize(raw); });
  else { const snap = JSON.stringify(S); const r = C.mergeStates(S, raw); S = r.state; commit(); toast(`Merged: ${r.added} added, ${r.updated} updated.`, () => { S = C.normalize(JSON.parse(snap)); commit(); }); }
};
ACT.wipe = () => undoable("Cleared everything.", () => { const keep = S.settings; S = C.emptyState(T()); S.settings = keep; });

// ======================================================== Run box (Ctrl+K)
const runIn = $("[data-run]"), runPop = $("[data-run-pop]");
let runItems = [], runHot = 0;
function runBuild() {
  const v = runIn.value.trim(); runItems = [];
  if (!v) { runPop.hidden = true; return; }
  const qm = X.quickMore(v, T(), (rest) => { const e = C.quickParse(rest); return e.kind === "event" ? { date: e.date, title: e.title } : null; });
  if (qm) runItems.push({ icon: { task: "tasks", expense: "money", income: "money", words: "writing" }[qm.kind], title: describeMore(qm), sub: "Enter", run: () => doMore(qm) });
  const q = qm ? { kind: "none" } : C.quickParse(v);
  if (q.kind !== "none") runItems.push({ icon: { grocery: "shopping", event: "calendar", timer: "timers", note: "notes" }[q.kind], title: C.describeQuick(q), sub: "Enter", run: () => doQuick(q) });
  for (const [id, a] of Object.entries(APPS)) if (a.name.toLowerCase().startsWith(v.toLowerCase())) runItems.push({ icon: id, title: `Open ${a.name}`, sub: "app", run: () => openApp(id) });
  const hits = [...C.search(S, v, 30), ...F.searchMore(S, v)].sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, 10);
  for (const hit of hits) runItems.push({ icon: hit.app, title: hit.title, sub: hit.detail, run: () => goHit(hit) });
  if (q.kind === "none" && !qm) {
    runItems.push({ icon: "tasks", title: `Add a task "${v}"`, sub: "quick add", run: () => doMore({ kind: "task", title: v, due: "" }) });
    const g = C.quickGrocery(v);
    runItems.push({ icon: "shopping", title: C.describeQuick(g), sub: "quick add", run: () => doQuick(g) });
    runItems.push({ icon: "notes", title: `Save a quick note "${v}"`, sub: "quick add", run: () => doQuick({ kind: "note", title: v }) });
  }
  runHot = 0; runPaint();
}
function runPaint() {
  runPop.hidden = !runItems.length;
  runPop.innerHTML = runItems.map((it, i) => `<button role="option" class="${i === runHot ? "hot" : ""}" aria-selected="${i === runHot}" data-i="${i}">${icon(it.icon)}<span>${h(it.title)}</span><small>${h(it.sub)}</small></button>`).join("");
}
function runGo(i) { const it = runItems[i]; if (!it) return; runIn.value = ""; runPop.hidden = true; it.run(); }
runIn.addEventListener("input", runBuild);
runIn.addEventListener("focus", runBuild);
runIn.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (runItems.length) { runHot = (runHot + (e.key === "ArrowDown" ? 1 : runItems.length - 1)) % runItems.length; runPaint(); } }
  else if (e.key === "Enter") { e.preventDefault(); runGo(runHot); }
  else if (e.key === "Escape") { runPop.hidden = true; runIn.blur(); }
});
runPop.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) runGo(Number(b.dataset.i)); });
function doQuick(q) {
  if (q.kind === "grocery") {
    const br = brain(), had = new Set(S.lists.map((l) => l.id)); let name = "";
    undoable(`Added ${q.title} to the list.`, () => { const l = targetList(); C.addEntry(l, q.title, q.qty, q.unit, br.category(q.title)); C.touch(l); ui.shopping.list = l.id; ui.shopping.view = "list"; name = l.title; });
    toastEl.querySelector("span").textContent = `Added ${q.title} to "${name}"${had.has(ui.shopping.list) ? "" : " (a new list)"}.`;
  } else if (q.kind === "event") {
    const when = (q.dates || [q.date]).map(C.shortDate).join(", ");
    const rep = { daily: ", every day", weekly: ", every week", monthly: ", every month", yearly: ", every year" }[q.repeat] || "";
    undoable(`Added "${q.title}" on ${when}${q.time ? " at " + q.time : ""}${rep}.`, () => {
      for (const d of q.dates || [q.date]) {
        const e = C.newEvent(q.title, d, q.time);
        if (q.repeat && q.repeat !== "none") e.repeat = q.repeat;
        if (q.remind >= 0) e.remind = q.remind;
        S.events.push(e);
      }
      Object.assign(ui.calendar, { sel: q.date, ym: q.date.slice(0, 7), edit: null });
    });
  }
  else if (q.kind === "timer") { C.startTimer(C.addTimer(S.timers, q.title || "Timer", q.seconds)); commit(); toast(`${C.clock(q.seconds)} timer started.`); }
  else if (q.kind === "note") undoable("Saved a quick note.", () => { const n = C.newRecord("note", q.title, { text: "", pinned: false }); S.notes.push(n); ui.notes.id = n.id; });
}
function describeMore(q) {
  if (q.kind === "task") return `Add the task "${q.title}"${q.due ? ` for ${C.shortDate(q.due)}` : ""}`;
  if (q.kind === "words") return `Log ${q.words} words written today`;
  const c = MN.parseCents(q.amount);
  return c ? `Log ${q.kind === "income" ? "income" : "spending"} of ${MN.fmtCents(c, S.money.symbol)}${q.note ? ` for "${q.note}"` : ""} today` : `"${q.amount}" isn't an amount`;
}
function doMore(q) {
  try {
    if (q.kind === "task") undoable(`Added the task "${q.title}".`, () => { X.addTask(S.tasks, { title: q.title, due: q.due }); });
    else if (q.kind === "words") undoable(`Logged ${q.words} words.`, () => { X.logWords(S.writing, q.date, q.words); });
    else undoable(`Logged ${q.kind === "income" ? "income" : "spending"} in Money.`, () => { MN.addTx(S.money, { date: q.date, kind: q.kind, amount: q.amount, note: q.note }); });
  } catch (e) { toast(e.message); }
}
function goHit(hit) {
  if (["home", "money", "pets", "garden", "tasks", "links", "writing", "dinner"].includes(hit.app)) { MORE_GO[hit.app]?.(hit); openApp(hit.app); return; }
  if (hit.app === "shopping") { ui.shopping.list = hit.id; ui.shopping.view = "list"; }
  else if (hit.app === "recipes") Object.assign(ui.recipes, { id: hit.id, edit: false, servings: null, q: "" });
  else if (hit.app === "notes") Object.assign(ui.notes, { id: hit.id, edit: false });
  else if (hit.app === "chores") ui.chores.chart = hit.id;
  else if (hit.app === "calendar") { const e = S.events.find((x) => x.id === hit.id); Object.assign(ui.calendar, { sel: e.date, ym: e.date.slice(0, 7), edit: e.id }); }
  openApp(hit.app);
}
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); runIn.focus(); runIn.select(); }
  else if (e.key === "Escape" && !menuEl.hidden) { menu(false); startBtn.focus(); }
});

// ======================================================== chart readouts (hover or keyboard focus)
function readout(el) {
  const fig = el.closest(".viz, .hbars-wrap"), out = fig?.querySelector(".viz-read"); if (!out) return;
  out.textContent = el.dataset.tip;
  fig.querySelectorAll(".hot").forEach((x) => x.classList.remove("hot")); el.classList.add("hot");
}
function readoutOff(fig) { const out = fig.querySelector(".viz-read"); if (out) out.textContent = out.dataset.hint || ""; fig.querySelectorAll(".hot").forEach((x) => x.classList.remove("hot")); }
layer.addEventListener("pointerover", (e) => { const t = e.target.closest("[data-tip]"); if (t && t.closest(".viz, .hbars-wrap")) readout(t); });
layer.addEventListener("pointerleave", (e) => { if (e.target.matches?.(".viz, .hbars-wrap") && !e.target.contains(document.activeElement)) readoutOff(e.target); }, true);
layer.addEventListener("focusin", (e) => { const t = e.target.closest("[data-tip]"); if (t && t.closest(".viz, .hbars-wrap")) readout(t); });

// ======================================================== the newer apps (win-*.js)
const MORE_GO = {};
const ctx = { VIEWS, ACT, CHG, INP, HELP, APPS, MORE_GO, h, opt, icon, T, get S() { return S; }, ui, commit, save, toast, undoable, field, win, download, printPage, slug, paint, paintAll, openApp, $$, els,
  /** Runs a change that may refuse (the logic throws plain-language errors): the message becomes a toast, nothing is saved. */
  attempt(msg, fn) {
    const snap = JSON.stringify(S);
    try { const r = fn(); commit(); if (msg) toast(typeof msg === "function" ? msg(r) : msg, () => { S = C.normalize(JSON.parse(snap)); commit(); toast("Undone."); }); return r ?? true; }
    catch (e) { S = C.normalize(JSON.parse(snap)); toast(e.message); paintAll(); return false; }
  },
  targetList, listOptions, brain };
for (const install of [installHome, installMoney, installPets, installGarden, installHouse]) install(ctx);

// ======================================================== start
if (new URLSearchParams(location.search).has("sample")) { S = C.demoState(T()); save(); }
paintChrome();   // the icons first: new windows open to the right of them
if (!wins.length) openApp("today", { focus: false });
else { layoutWins(); paintAll(); }
clockTick();
setInterval(tick, 1000);
window.addEventListener("resize", () => {
  const W = desk.clientWidth, H = desk.clientHeight;
  for (const w of wins) { w.w = Math.min(w.w, Math.max(300, W - 4)); w.h = Math.min(w.h, Math.max(180, H - 4)); w.x = Math.min(w.x, Math.max(0, W - 120)); w.y = Math.min(w.y, Math.max(0, H - 40)); }
  layoutWins();
});
if (firstVisit) save();
