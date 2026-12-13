// Wiki Book Editor: the rules of Ignis Unity Kit's GameWiki and LineCodes, in JavaScript, with no DOM. They must
// match the C# in package/Runtime exactly: tests/unity-kit.test.mjs checks the same examples as the package's tests.

export const HOW_TO = "How to play";
export const CONTROLS = "Controls";

// ---- line codes ---------------------------------------------------------------------------------------------------
const enc = new TextEncoder();
/** PREFIX-XXXXX: FNV-1a 32 over the UTF-8 of the trimmed text, low 20 bits, 5 hex digits. "" for empty text. */
export function lineCode(prefix, text) {
  const t = String(text ?? "").trim();
  if (!t) return "";
  let h = 2166136261;
  for (const b of enc.encode(t)) { h ^= b; h = Math.imul(h, 16777619) >>> 0; }
  return `${prefix}-${(h & 0xfffff).toString(16).toUpperCase().padStart(5, "0")}`;
}

const SPEAKER = /^\s*([^:\n]{1,24}):\s+(?=\S)/;
/** Codes for every non-empty line of a script. With speakers on, "Keeper: Hello" is coded from "Hello" (the text a
 *  game passes to LineCodes) and the speaker is kept apart. */
export function scriptCodes(script, prefix, { speakers = true } = {}) {
  const out = [];
  String(script ?? "").split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const m = speakers ? SPEAKER.exec(raw) : null;
    const text = m ? raw.slice(m[0].length) : raw;
    out.push({ n: i + 1, speaker: m ? m[1].trim() : "", text: text.trim(), code: lineCode(prefix, text) });
  });
  return out;
}

// ---- search, categories, clean-up (same rules as GameWiki.cs) -----------------------------------------------------
export const plain = (s) => String(s ?? "").replace(/<[^>]+>/g, "");

export function score(e, words) {
  const t = (e.title ?? "").toLowerCase(), b = plain(e.body).toLowerCase(),
    k = (e.tags ?? []).join(" ").toLowerCase(), c = (e.category ?? "").toLowerCase();
  let s = 0;
  for (const w of words) {
    if (t.includes(w)) s += t.startsWith(w) ? 12 : 8;
    else if (k.includes(w) || c.includes(w)) s += 4;
    else if (b.includes(w)) s += 1;
    else return 0;
  }
  return s;
}

const cmpI = (a, b) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; };

/** Every word must match; title hits first, then tags / category, then text; ties by title. */
export function search(entries, query) {
  const words = String(query ?? "").toLowerCase().split(/[ ,]+/).filter(Boolean);
  if (!words.length) return entries;
  return entries.map((e) => [e, score(e, words)]).filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1] || cmpI(a[0].title ?? "", b[0].title ?? "")).map(([e]) => e);
}

/** Display order: How to play, the book's order list, the rest alphabetically, Controls last. */
export function categories(entries, order = []) {
  const cats = [...new Set(entries.map((e) => e.category || "Other"))];
  const rank = (c) => (c === HOW_TO ? -2 : c === CONTROLS ? Infinity : order.includes(c) ? order.indexOf(c) : 100000);
  return cats.sort((a, b) => rank(a) - rank(b) || cmpI(a, b));
}

export function clean(s) {
  if (!s) return "";
  s = s.replace(/<[^>]+>/g, " ");
  s = s.replace(/\b[A-Z0-9]{1,4}(-[A-Z0-9.]{1,8}){1,4}\b/g, " ");
  s = s.split("\n")[0];
  s = s.replace(/\s{2,}(F\d{1,2}|Tab|Esc|[A-Z])\s*$/, "");
  s = s.replace(/[([][^)\]]*[)\]]/g, " ");
  s = s.replace(/[\d/%$:,.+-]+\s*$/, "");
  return s.replace(/\s+/g, " ").replace(/^[ \-:.·]+|[ \-:.·]+$/g, "");
}

/** The page for some on-screen text: exact title, else shortest title containing it, else longest title inside it. */
export function find(entries, text) {
  const q = clean(text).toLowerCase(); if (q.length < 2) return null;
  const named = entries.filter((e) => e.title && e.title.length >= 3);
  return entries.find((e) => (e.title ?? "").toLowerCase() === q)
    ?? [...named].sort((a, b) => a.title.length - b.title.length).find((e) => e.title.toLowerCase().includes(q))
    ?? [...named].sort((a, b) => b.title.length - a.title.length).find((e) => q.includes(e.title.toLowerCase()))
    ?? null;
}

// ---- the book file ------------------------------------------------------------------------------------------------
const list = (v) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : typeof v === "string" ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);

/** Reads Resources/Wiki/<book>.json. Also accepts the short keys (c, t, b, i, k, s) of older studio books. */
export function parseBook(text) {
  let raw;
  try { raw = JSON.parse(text); } catch (e) { throw new Error(`Not valid JSON: ${e.message}`); }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("A wiki book is a JSON object with an \"entries\" list.");
  const src = Array.isArray(raw.entries) ? raw.entries : [];
  const entries = src.filter((e) => e && typeof e === "object").map((e) => ({
    category: String(e.category ?? e.c ?? "").trim() || "Other",
    title: String(e.title ?? e.t ?? "").trim(),
    body: String(e.body ?? e.b ?? ""),
    icon: String(e.icon ?? e.i ?? "").trim(),
    tags: list(e.tags ?? e.k),
    see: list(e.see ?? e.s),
  }));
  return { title: String(raw.title ?? ""), intro: String(raw.intro ?? ""), order: list(raw.order), entries };
}

/** The JSON GameWiki reads, with empty optional fields left out, two-space indented. */
export function bookJson(book) {
  const entries = book.entries.filter((e) => e.title.trim()).map((e) => {
    const o = { category: e.category, title: e.title.trim(), body: e.body };
    if (e.icon) o.icon = e.icon;
    if (e.tags?.length) o.tags = e.tags;
    if (e.see?.length) o.see = e.see;
    return o;
  });
  const out = { title: book.title || undefined, intro: book.intro || undefined, order: book.order?.length ? book.order : undefined, entries };
  return JSON.stringify(out, null, 2) + "\n";
}

/** Things worth fixing before shipping the book, each tied to an entry index (or -1 for the book). */
export function check(book) {
  const out = [], seen = new Map();
  const titles = new Set(book.entries.map((e) => e.title.trim().toLowerCase()).filter(Boolean));
  book.entries.forEach((e, i) => {
    const t = e.title.trim();
    if (!t) { out.push({ i, level: "bad", msg: "No title: GameWiki skips pages without one." }); return; }
    const key = `${e.category}|${t}`.toLowerCase();
    if (seen.has(key)) out.push({ i, level: "bad", msg: `Same category and title as card ${seen.get(key) + 1}: only the first is shown.` });
    else seen.set(key, i);
    if (!plain(e.body).trim()) out.push({ i, level: "warn", msg: "No text yet: the page will say \"(no text yet)\"." });
    for (const s of e.see ?? []) if (!titles.has(s.toLowerCase())) out.push({ i, level: "warn", msg: `"See also" points at "${s}", which isn't a page in this book.` });
    if (/<(?!\/?(b|i|color|size)\b)[^>]+>/i.test(e.body)) out.push({ i, level: "warn", msg: "Uses a tag uGUI text can't show (only <b>, <i>, <color> and <size> work)." });
    if (e.category === HOW_TO || e.category === CONTROLS) out.push({ i, level: "info", msg: `"${e.category}" is also filled by the game (AddHowTo / AddControl); the pages are merged.` });
  });
  for (const o of book.order ?? []) if (!book.entries.some((e) => e.category === o)) out.push({ i: -1, level: "info", msg: `The order list names "${o}", which has no cards.` });
  return out;
}

export function emptyBook() { return { title: "", intro: "", order: [], entries: [] }; }
export function newEntry(category = "Other") { return { category, title: "", body: "", icon: "", tags: [], see: [] }; }

/** Moves a category one place up or down the order list (adding every category to it first). */
export function moveCategory(book, cat, dir) {
  const order = categories(book.entries, book.order).filter((c) => c !== HOW_TO && c !== CONTROLS);
  const i = order.indexOf(cat), j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return book.order;
  [order[i], order[j]] = [order[j], order[i]];
  return (book.order = order);
}

export const DEMO = {
  title: "Field Guide",
  intro: "Everything on the island",
  order: ["Creatures", "Places"],
  entries: [
    { category: "How to play", title: "Your first day", body: "Wake up, water the garden, then walk down to the pier.\n\nThe <b>bell</b> rings at noon: that's when the ferry comes.", icon: "", tags: ["start", "day"], see: ["Old Pier"] },
    { category: "Creatures", title: "Mossback", body: "Slow, friendly, loves rain. Leave a cabbage by the pond and one will visit.", icon: "Icons/mossback", tags: ["rain", "pond"], see: ["Pond"] },
    { category: "Creatures", title: "Rain frog", body: "Sings before storms. Count the croaks: one per hour until the rain.", icon: "", tags: ["weather"], see: [] },
    { category: "Creatures", title: "Lantern moth", body: "Only comes out after dark. Follows anything that glows.", icon: "", tags: ["night"], see: ["Lantern oil"] },
    { category: "Places", title: "Pond", body: "Fills up when it rains. <i>Something</i> lives at the bottom.", icon: "", tags: [], see: ["Mossback", "Rain frog"] },
    { category: "Places", title: "Old Pier", body: "Where the boats used to come in. The ferry still stops here twice a day.", icon: "", tags: ["boats", "ferry"], see: ["Ferry ticket"] },
    { category: "Items", title: "Lantern oil", body: "Keeps a lantern lit through one night.", icon: "Icons/oil", tags: ["shop"], see: [] },
    { category: "Items", title: "Watering can", body: "", icon: "", tags: ["tools"], see: [] },
  ],
};
