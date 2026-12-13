import { HOW_TO, CONTROLS, search, categories, parseBook, bookJson, check, emptyBook, newEntry, moveCategory, scriptCodes, plain, DEMO } from "./core.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const STORE = "ignis.wbe.book";
const clone = (o) => JSON.parse(JSON.stringify(o));

// first visit: open the sample book, like every Ignis27 tool; after that, whatever was last open
const firstVisit = localStorage.getItem(STORE) === null;
let book = load() ?? (firstVisit ? clone(DEMO) : emptyBook());
let cat = null, cur = -1, query = "";
let previewCat = null, previewCur = -1;

function load() { try { const s = localStorage.getItem(STORE); return s ? parseBook(s) : null; } catch { return null; } }
let saveTimer = 0;
function persist() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem(STORE, bookJson(book)); } catch { /* storage full or off */ } }, 300); }

function toast(text) {
  const t = $("[data-toast]"); t.textContent = text; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => (t.hidden = true), 2600);
}
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** uGUI rich text to safe HTML: only <b>, <i>, <color=..> and <size=..> come through. */
function rich(s) {
  return esc(s)
    .replace(/&lt;(\/?)(b|i)&gt;/g, "<$1$2>")
    .replace(/&lt;color=(#[0-9a-fA-F]{3,8}|[a-z]+)&gt;/g, '<span style="color:$1">').replace(/&lt;\/color&gt;/g, "</span>")
    .replace(/&lt;size=(\d{1,3})&gt;/g, (_, n) => `<span style="font-size:${Math.max(8, Math.min(40, n)) / 15}em">`).replace(/&lt;\/size&gt;/g, "</span>")
    .replace(/\n/g, "<br>");
}

// ---- catalogue ----------------------------------------------------------------------------------------------------
function cats() { return categories(book.entries, book.order); }
function shown() { return query.trim() ? search(book.entries, query) : book.entries; }

function render() {
  const all = cats(), hits = shown(), searching = !!query.trim();
  if (!searching && (cat == null || !all.includes(cat))) cat = all[0] ?? null;
  $("[data-book-title]").value = book.title; $("[data-book-intro]").value = book.intro;
  $("[data-cat-list]").innerHTML = all.map((c) => `<option value="${esc(c)}">`).join("");

  // drawers
  const ol = $("[data-drawers]"); ol.textContent = "";
  for (const c of all) {
    const n = hits.filter((e) => e.category === c).length, total = book.entries.filter((e) => e.category === c).length;
    const li = document.createElement("li");
    li.className = "drawer" + (!searching && c === cat ? " open" : "") + (searching && !n ? " dim" : "");
    const fixed = c === HOW_TO || c === CONTROLS;
    li.innerHTML = `<button class="drawer-front"><span class="label-card"><span class="label-name"></span><span class="label-count"></span></span><span class="pull" aria-hidden="true"></span></button>
      ${fixed ? "" : '<span class="nudge"><button data-up title="Move up">▲</button><button data-down title="Move down">▼</button></span>'}`;
    li.querySelector(".label-name").textContent = c;
    li.querySelector(".label-count").textContent = searching ? n : total;
    li.querySelector(".drawer-front").addEventListener("click", () => { cat = c; query = ""; $("[data-search]").value = ""; cur = book.entries.findIndex((e) => e.category === c); render(); });
    li.querySelector("[data-up]")?.addEventListener("click", () => { moveCategory(book, c, -1); persist(); render(); });
    li.querySelector("[data-down]")?.addEventListener("click", () => { moveCategory(book, c, 1); persist(); render(); });
    ol.append(li);
  }

  // cards in the tray
  const list = searching ? hits : book.entries.filter((e) => e.category === cat).sort((a, b) => a.title.localeCompare(b.title));
  const nameBox = $("[data-cat-name]");
  nameBox.value = searching ? `Search: ${query}` : cat ?? ""; nameBox.disabled = searching || !cat; nameBox.hidden = !searching && !cat;
  $("[data-tray-count]").textContent = `${list.length} ${list.length === 1 ? "card" : "cards"}`;
  const notes = check(book);
  const cards = $("[data-cards]"); cards.textContent = "";
  for (const e of list) {
    const i = book.entries.indexOf(e);
    const flags = notes.filter((w) => w.i === i && w.level !== "info");
    const li = document.createElement("li");
    li.innerHTML = `<button class="card${i === cur ? " on" : ""}"><span class="card-name"></span><span class="card-line"></span>${searching ? '<span class="card-cat"></span>' : ""}${flags.length ? `<span class="flag ${flags.some((f) => f.level === "bad") ? "bad" : ""}" title="${esc(flags.map((f) => f.msg).join("\n"))}">${flags.length}</span>` : ""}</button>`;
    li.querySelector(".card-name").textContent = e.title || "(untitled)";
    li.querySelector(".card-line").textContent = plain(e.body).split("\n")[0] || "No text yet";
    if (searching) li.querySelector(".card-cat").textContent = e.category;
    li.querySelector("button").addEventListener("click", () => { cur = i; if (!searching) cat = e.category; render(); $("[data-f='title']").focus(); });
    cards.append(li);
  }
  if (cur >= book.entries.length) cur = -1;
  if (cur < 0 && list.length) cur = book.entries.indexOf(list[0]);

  // notes
  const real = notes.filter((w) => w.level !== "info");
  $("[data-notes-count]").textContent = real.length ? `${real.length} ${real.length === 1 ? "note" : "notes"} to check` : "No notes";
  $("[data-notes-count]").parentElement.classList.toggle("has", real.length > 0);
  $("[data-notes]").innerHTML = notes.map((w) => `<li class="${w.level}"><button data-go="${w.i}">${w.i >= 0 ? `<b>${esc(book.entries[w.i].title || "(untitled)")}</b> ` : ""}${esc(w.msg)}</button></li>`).join("") || "<li>Nothing to fix.</li>";
  $$("[data-go]").forEach((b) => b.addEventListener("click", () => { const i = +b.dataset.go; if (i >= 0) { cur = i; cat = book.entries[i].category; query = ""; $("[data-search]").value = ""; b.closest("details").open = false; render(); } }));

  editor(notes);
  if (book.entries[cur]?.title.trim()) { previewCat = book.entries[cur].category; previewCur = cur; }
  preview();
}

function editor(notes) {
  const e = book.entries[cur], empty = !book.entries.length;
  $("[data-desk-empty]").hidden = !empty;
  $("[data-editor]").hidden = !e;
  if (!e) return;
  for (const el of $$("[data-f]")) {
    const v = e[el.dataset.f];
    const text = Array.isArray(v) ? v.join(", ") : v;
    if (document.activeElement !== el) el.value = text;
  }
  $("[data-card-notes]").innerHTML = notes.filter((w) => w.i === cur).map((w) => `<li class="${w.level}">${esc(w.msg)}</li>`).join("");
}

for (const el of $$("[data-f]")) {
  el.addEventListener("input", () => {
    const e = book.entries[cur]; if (!e) return;
    const k = el.dataset.f;
    e[k] = k === "tags" || k === "see" ? el.value.split(",").map((x) => x.trim()).filter(Boolean) : el.value;
    if (k === "category") { e.category = el.value.trim() || "Other"; cat = e.category; }
    persist(); render();
  });
}

$("[data-book-title]").addEventListener("input", (ev) => { book.title = ev.target.value; persist(); preview(); });
$("[data-book-intro]").addEventListener("input", (ev) => { book.intro = ev.target.value; persist(); preview(); });
$("[data-search]").addEventListener("input", (ev) => { query = ev.target.value; cur = -1; render(); });
$("[data-cat-name]").addEventListener("change", (ev) => {
  const to = ev.target.value.trim(); if (!to || !cat || to === cat) return;
  for (const e of book.entries) if (e.category === cat) e.category = to;
  book.order = book.order.map((o) => (o === cat ? to : o));
  cat = to; persist(); render();
});

function addCard(category) {
  const c = category ?? cat ?? "Places";
  book.entries.push(newEntry(c)); cur = book.entries.length - 1; cat = c; query = ""; $("[data-search]").value = "";
  persist(); render(); $("[data-f='title']").focus();
}
$("[data-add-card]").addEventListener("click", () => addCard());
$("[data-add-card-2]").addEventListener("click", () => addCard("How to play"));
$("[data-add-cat]").addEventListener("click", () => {
  let n = 1, name = "New drawer"; const all = cats();
  while (all.includes(name)) name = `New drawer ${++n}`;
  addCard(name);
  setTimeout(() => { const box = $("[data-cat-name]"); box.focus(); box.select(); }, 0);
});
$("[data-delete]").addEventListener("click", () => {
  const e = book.entries[cur]; if (!e) return;
  book.entries.splice(cur, 1); cur = -1; persist(); render();
  toast(`Removed "${e.title || "untitled"}".`);
});

// ---- book files ---------------------------------------------------------------------------------------------------
function useBook(b, note) { book = b; cat = null; cur = -1; query = ""; $("[data-search]").value = ""; persist(); render(); if (note) toast(note); }
$("[data-new]").addEventListener("click", () => { if (book.entries.length && !confirm("Start a new, empty book? Save this one first if you want to keep it.")) return; useBook(emptyBook(), "A new, empty book."); });
for (const b of $$("[data-demo], [data-demo-2]")) b.addEventListener("click", () => useBook(clone(DEMO), "The sample book: a few cards to look around."));
async function openFile(file) {
  if (!file) return;
  try { useBook(parseBook(await file.text()), `Opened ${file.name}: ${book.entries.length} cards.`); }
  catch (err) { toast(`${file.name}: ${err.message}`); }
}
$("[data-open]").addEventListener("change", (ev) => { openFile(ev.target.files[0]); ev.target.value = ""; });
addEventListener("dragover", (ev) => { ev.preventDefault(); document.body.classList.add("dragging"); });
addEventListener("dragleave", (ev) => { if (!ev.relatedTarget) document.body.classList.remove("dragging"); });
addEventListener("drop", (ev) => { ev.preventDefault(); document.body.classList.remove("dragging"); openFile(ev.dataTransfer.files[0]); });
$("[data-save]").addEventListener("click", () => {
  const name = (book.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "wiki") + ".json";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bookJson(book)], { type: "application/json" })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  const untitled = book.entries.filter((e) => !e.title.trim() && (e.body.trim() || e.tags?.length || e.icon)).length;
  if (untitled) { toast(`Saved ${name}, but ${untitled} card${untitled === 1 ? " has" : "s have"} no title and ${untitled === 1 ? "was" : "were"} left out: give ${untitled === 1 ? "it" : "them"} a title and save again.`); return; }
  toast(`Saved ${name}. Put it in Assets/Resources/Wiki/ and set GameWiki.Book = "${name.replace(/\.json$/, "")}".`);
});

// ---- the in-game preview: GameWiki's window in miniature -----------------------------------------------------------
function preview() {
  const box = $("[data-preview]");
  const all = book.entries.filter((e) => e.title.trim());
  const list = cats().filter((c) => all.some((e) => e.category === c));
  if (!list.includes(previewCat)) previewCat = list[0] ?? null;
  const ents = all.filter((e) => e.category === previewCat).sort((a, b) => a.title.localeCompare(b.title));
  const sel = book.entries[cur] && book.entries[cur].category === previewCat && book.entries[cur].title.trim() ? book.entries[cur] : ents.includes(book.entries[previewCur]) ? book.entries[previewCur] : ents[0];
  const title = book.title.trim() || "My game wiki";
  box.innerHTML = `<div class="g-head"><b>${esc(title)}</b><span>${esc(book.intro)}</span><i>Close</i></div>
    <div class="g-bar"><span>Search: a name, an item, a place, a key...</span><em>${all.length} pages</em><i>Back</i><i>Next</i><i>Random</i><i>Star</i></div>
    <div class="g-cols"><ul class="g-cats">${list.map((c) => `<li class="${c === previewCat ? "on" : ""}" data-pc="${esc(c)}">${esc(c)} <small>${all.filter((e) => e.category === c).length}</small></li>`).join("")}</ul>
    <ul class="g-ents">${ents.map((e) => `<li class="${e === sel ? "on" : ""}" data-pe="${book.entries.indexOf(e)}">${esc(e.title)}</li>`).join("")}</ul>
    <div class="g-page">${sel ? page(sel, all) : '<p class="g-dim">Pick a topic on the left, or type in the search box.</p>'}</div></div>`;
  box.querySelectorAll("[data-pc]").forEach((li) => li.addEventListener("click", () => { previewCat = li.dataset.pc; previewCur = -1; preview(); }));
  box.querySelectorAll("[data-pe]").forEach((li) => li.addEventListener("click", () => { previewCur = +li.dataset.pe; cur = previewCur; cat = book.entries[cur].category; render(); }));
  box.querySelectorAll("[data-see]").forEach((a) => a.addEventListener("click", () => { const i = +a.dataset.see; previewCat = book.entries[i].category; previewCur = cur = i; cat = previewCat; render(); }));
}

function page(e, all) {
  const links = (e.see ?? []).map((s) => all.find((x) => x.title.toLowerCase() === s.toLowerCase())).filter(Boolean).slice(0, 6);
  const tags = (e.tags ?? []).filter((t) => !e.category.toLowerCase().includes(t.toLowerCase()));
  return `<div class="g-title">${e.icon ? `<span class="g-icon" title="${esc(e.icon)}">icon</span>` : ""}<div><b>${esc(e.title)}</b><span>${esc(e.category)}</span></div></div>
    <p>${e.body.trim() ? rich(e.body) : '<span class="g-dim">(no text yet)</span>'}</p>
    ${links.length ? `<p class="g-see">See also</p>${links.map((x) => `<a data-see="${book.entries.indexOf(x)}">${esc(x.title)} <small>${esc(x.category)}</small></a>`).join("")}` : ""}
    ${tags.length ? `<p class="g-dim small">Tags: ${esc(tags.join(", "))}</p>` : ""}`;
}

// ---- line codes ---------------------------------------------------------------------------------------------------
function codes() {
  const prefix = ($("[data-prefix]").value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") || "X");
  const rows = scriptCodes($("[data-script]").value, prefix, { speakers: $("[data-speakers]").checked });
  const want = $("[data-find-code]").value.trim().toUpperCase();
  $("[data-codes]").innerHTML = rows.map((r) => `<tr class="${want.length >= 3 && r.code.includes(want) ? "hit" : ""}"><td>${r.n}</td><td><code>${r.code}</code></td><td>${esc(r.speaker)}</td><td>${esc(r.text)}</td></tr>`).join("")
    || '<tr><td colspan="4">Paste some lines on the left.</td></tr>';
  const hint = $("[data-code-hint]");
  if (want) {
    const hit = rows.find((r) => r.code === want);
    const some = rows.filter((r) => r.code.includes(want));
    hint.textContent = hit ? `${want} is line ${hit.n}.`
      : some.length && want.length >= 3 ? `${some.length} ${some.length === 1 ? "line matches" : "lines match"} so far: keep typing the code.`
      : `${want} isn't in this script. Check the prefix, or whether speakers are part of the line in your game.`;
  } else hint.textContent = `In the game: LineCodes.TagText("${prefix}", line) + line`;
  $("[data-copy-codes]").onclick = async () => {
    const tsv = "Line\tCode\tSpeaker\tText\n" + rows.map((r) => [r.n, r.code, r.speaker, r.text].join("\t")).join("\n");
    try { await navigator.clipboard.writeText(tsv); toast("Copied: paste into a spreadsheet."); } catch { toast("Copying isn't allowed here: select the table instead."); }
  };
}
for (const s of ["[data-prefix]", "[data-script]", "[data-find-code]", "[data-speakers]"]) $(s).addEventListener("input", codes);

// ---- tabs ---------------------------------------------------------------------------------------------------------
for (const b of $$("[data-tab-btn]")) b.addEventListener("click", () => {
  for (const x of $$("[data-tab-btn]")) x.setAttribute("aria-pressed", String(x === b));
  for (const p of $$("[data-tab]")) p.hidden = p.dataset.tab !== b.dataset.tabBtn;
});

render();
codes();
