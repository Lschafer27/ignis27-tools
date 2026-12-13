// Storefront Maker: page art for an asset pack (itch.io cover, preview sheets, contact sheet, listing text).
// No DOM: images are { width, height, data } with RGBA bytes, layouts are plain rectangles, so this runs (and is tested)
// in Node. The page draws the rectangles. MIT licence, Ignis27 Studios.
import { gutterPeriod } from "../walk-sheet/core.js";

export const COVER = { w: 630, h: 500 };           // itch.io cover image size
/** Cover sizes for different shops and posts. */
export const COVER_SIZES = {
  itch: { label: "itch.io cover · 630 × 500", w: 630, h: 500 },
  social: { label: "Link card · 1200 × 630", w: 1200, h: 630 },
  square: { label: "Square post · 1080 × 1080", w: 1080, h: 1080 },
  wide: { label: "Wide banner · 1920 × 1080", w: 1920, h: 1080 },
  card: { label: "Small card · 420 × 280", w: 420, h: 280 },
};
export const THEMES = {
  ember: { label: "Ember (dark)", bg: "#14121c", panel: "#1f1c2c", ink: "#f4ecdf", accent: "#ff8a3d", muted: "#a59fb4" },
  parchment: { label: "Parchment", bg: "#201816", panel: "#2c2220", ink: "#f6e9d2", accent: "#d6a04c", muted: "#b9a58a" },
  night: { label: "Night sky", bg: "#0a0b18", panel: "#151833", ink: "#eef2ff", accent: "#6fd3ff", muted: "#9aa3c7" },
  meadow: { label: "Meadow", bg: "#16241a", panel: "#1f3324", ink: "#eef6e4", accent: "#9fd65a", muted: "#a7bd9a" },
  paper: { label: "Paper (light)", bg: "#f3eee4", panel: "#e6dfd1", ink: "#2a2420", accent: "#c0502a", muted: "#7a6f64" },
};
export const FONTS = {
  serif: { label: "Serif (Georgia)", css: 'Georgia, "Times New Roman", serif' },
  display: { label: "Display (Orbitron)", css: '"Orbitron", ui-monospace, monospace' },
  sans: { label: "Sans", css: 'system-ui, "Segoe UI", Roboto, sans-serif' },
  mono: { label: "Mono", css: 'ui-monospace, Consolas, "Courier New", monospace' },
};

// ---- names and groups ----------------------------------------------------------------------------------------------
export const IMAGE_EXT = /\.(png|gif|webp|jpe?g|bmp)$/i;
const JUNK = /(^|\/)(__macosx|\.[^/]*|thumbs\.db)(\/|$)/i;
export const isImagePath = (p) => IMAGE_EXT.test(p) && !JUNK.test(p);

/** "walk_cycles-v2.png" -> "Walk cycles v2" */
export function prettyName(s) {
  const t = String(s).replace(/^.*\//, "").replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}

/**
 * Groups image paths by the first folder below the folder they all share. Files sitting in that shared folder itself
 * form a group too. Returns [{ id, label, items: [index] }] in folder order.
 */
export function groupPaths(paths) {
  const dirs = paths.map((p) => p.split("/").slice(0, -1));
  let common = dirs[0] ? dirs[0].length : 0;
  for (const d of dirs) {
    let i = 0;
    while (i < common && i < d.length && d[i] === dirs[0][i]) i++;
    common = i;
  }
  const groups = new Map();
  paths.forEach((p, i) => {
    // the first folder that says what's inside, past ones like "png" or "96px"; else the first folder as it is
    const id = dirs[i].slice(common).find((d) => !isGenericName(d)) ?? dirs[i][common] ?? "";
    if (!groups.has(id)) groups.set(id, { id, label: id ? prettyName(id) : "Sprites", items: [] });
    groups.get(id).items.push(i);
  });
  return [...groups.values()].sort((a, b) => (a.id === "") - (b.id === "") || a.id.localeCompare(b.id, undefined, { numeric: true }));
}
/** A folder that holds one export size of the whole pack: "32px", "64x64", "2x", "@2x", "x3", "hd". */
const SIZE_DIR = /^(\d+\s*px|\d+x\d+|@?\d+x|x\d+|hd|sd)$/i;
const sizeOf = (tag) => (tag ? Number((tag.match(/\d+/g) || [0]).at(-1)) || (/hd/i.test(tag) ? 2 : 1) : 0);

/**
 * Packs that ship every sprite in several sizes (32px/, 64px/, 96px/ ...): one copy of each, the smallest. Only when most
 * files really do come in more than one size. Returns { keep: [index], sizes: ["32px", ...], chosen, dropped }.
 */
export function sizeVariants(paths) {
  const all = { keep: paths.map((_, i) => i), sizes: [], chosen: "", dropped: 0 };
  const byKey = new Map(), tags = new Set();
  paths.forEach((p, i) => {
    const parts = p.split("/"), file = parts.pop();
    const tag = parts.filter((d) => SIZE_DIR.test(d)).join("/");
    const key = [...parts.filter((d) => !SIZE_DIR.test(d)), file].join("/");
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push({ i, tag });
    if (tag) tags.add(tag);
  });
  const multi = [...byKey.values()].filter((v) => v.length > 1).length;
  if (!tags.size || multi < byKey.size * 0.5) return all;
  const keep = [];
  // the smallest: pixel art at its true size (the cover and sheets enlarge it crisply), and the pixel grid stays right
  for (const v of byKey.values()) keep.push(v.reduce((a, b) => (sizeOf(b.tag) < sizeOf(a.tag) ? b : a)).i);
  keep.sort((a, b) => a - b);
  const sizes = [...tags].sort((a, b) => sizeOf(a) - sizeOf(b));
  return { keep, sizes, chosen: sizes[0], dropped: paths.length - keep.length };
}

/** The folder (or zip) name everything sits in, as a title: "Ancient_Greece_Myths" -> "Ancient Greece Myths". */
export function packTitle(paths, fallback = "My Asset Pack") {
  const first = paths[0]?.split("/") ?? [];
  return first.length > 1 && !isGenericName(first[0]) ? prettyName(first[0]) : fallback;
}
/** Folder names that say how the files were exported, not what the pack is: "32px", "png", "sprites", "export"... */
export function isGenericName(s) {
  const t = String(s).trim().toLowerCase().replace(/[_-]+/g, " ");
  return /^(\d+\s*(px|x\d+)?|x?\d+x|\d+x\d+|png|pngs|gif|sprites?|sprite sheets?|sheets?|assets?|art|graphics|images?|img|export(ed)?|output|out|final|files?|pack|new folder( \(\d+\))?|untitled( folder)?|download(s)?|tiles?|textures?|res|resources|hd|sd|small|large|scaled|1x|2x|3x|4x)$/.test(t);
}

// ---- looking at one image ------------------------------------------------------------------------------------------
/** Bounds of the solid pixels (alpha >= 8) inside rect, or null if it is empty. */
export function contentBox(img, rect = { x: 0, y: 0, w: img.width, h: img.height }) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = rect.y; y < rect.y + rect.h; y++)
    for (let x = rect.x; x < rect.x + rect.w; x++)
      if (img.data[(y * img.width + x) * 4 + 3] >= 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Is this an animation sheet? Only says yes on clear evidence: evenly spaced empty gutters between frames, along one
 * or both axes. Returns { fw, fh, frames } (frames 1 = a single picture).
 */
export function detectFrames(img) {
  const cols = new Array(img.width).fill(false), rows = new Array(img.height).fill(false);
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++)
      if (img.data[(y * img.width + x) * 4 + 3] >= 8) { cols[x] = true; rows[y] = true; }
  const runs = (occ) => occ.filter((v, i) => v && (i === 0 || !occ[i - 1])).length;
  const ok = (p, n) => p >= 8 && n % p === 0 && n / p >= 2;
  const px = gutterPeriod(cols), py = gutterPeriod(rows);
  // two blobs side by side could be one sprite in two parts: ask for three frames, or gutters both ways
  const both = ok(px, img.width) && ok(py, img.height);
  let fw = ok(px, img.width) && (both || runs(cols) >= 3) ? px : img.width;
  let fh = ok(py, img.height) && (both || runs(rows) >= 3) ? py : img.height;
  // one axis split but not the other (rows touching across the sheet): look again inside the first strip only
  const strip = (x0, w, y0, h) => {
    const c = new Array(w).fill(false), r = new Array(h).fill(false);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      if (img.data[((y0 + y) * img.width + x0 + x) * 4 + 3] >= 8) { c[x] = true; r[y] = true; }
    return { c, r };
  };
  // the smallest frame size whose cut lines all land on empty lines, with something in every frame
  const cuts = (occ) => {
    for (let s = 8; s <= occ.length / 2; s++) {
      if (occ.length % s) continue;
      let good = true;
      for (let k = 0; k < occ.length / s && good; k++) {
        if (k && occ[k * s] && occ[k * s - 1]) good = false;
        if (!occ.slice(k * s, (k + 1) * s).some(Boolean)) good = false;
      }
      if (good) return s;
    }
    return 0;
  };
  if (fw < img.width && fh === img.height) { const p = cuts(strip(0, fw, 0, img.height).r); if (p) fh = p; }
  else if (fh < img.height && fw === img.width) { const p = cuts(strip(0, img.width, 0, fh).c); if (p) fw = p; }
  // a strip of square frames (192x48 = 4 frames of 48): only when every square holds a sprite that stays clear of its sides
  if (fw === img.width && fh === img.height) {
    const n = img.width / img.height, m = img.height / img.width;
    const sq = Number.isInteger(n) && n >= 3 ? [img.height, img.height, n, true] : Number.isInteger(m) && m >= 3 ? [img.width, img.width, m, false] : null;
    if (sq && sq[0] >= 8) {
      const [s, , count, across] = sq;
      let clear = true;
      for (let k = 0; k < count && clear; k++) {
        const b = contentBox(img, across ? { x: k * s, y: 0, w: s, h: s } : { x: 0, y: k * s, w: s, h: s });
        if (!b) { clear = false; break; }
        clear = across ? b.x > k * s && b.x + b.w < (k + 1) * s : b.y > k * s && b.y + b.h < (k + 1) * s;
      }
      if (clear) { fw = s; fh = s; }
    }
  }
  // a packed sheet whose rows hold different counts (so no even gutters): cut lines that never cross a sprite, both
  // ways, and only when neighbouring frames share a silhouette, so a grid of different icons stays one picture
  if (fw === img.width && fh === img.height) {
    const cw = cuts(cols), ch = cuts(rows);
    if (cw >= 16 && ch >= 16 && img.width / cw * (img.height / ch) >= 4 && sameShape(img, cw, ch)) { fw = cw; fh = ch; }
  }
  return { fw, fh, frames: (img.width / fw) * (img.height / fh) };
}

/** Do the first frames of the sheet look like one sprite moving? Silhouettes overlap (aligned on their feet) by half. */
function sameShape(img, fw, fh) {
  const boxes = [];
  for (let y = 0; y + fh <= img.height && boxes.length < 3; y += fh)
    for (let x = 0; x + fw <= img.width && boxes.length < 3; x += fw) { const b = contentBox(img, { x, y, w: fw, h: fh }); if (b) boxes.push(b); }
  if (boxes.length < 2) return false;
  const solid = (b, dx, dy) => dx >= 0 && dy >= 0 && dx < b.w && dy < b.h && img.data[((b.y + dy) * img.width + b.x + dx) * 4 + 3] >= 128;
  for (let k = 1; k < boxes.length; k++) {
    const A = boxes[0], B = boxes[k], W = Math.max(A.w, B.w), H = Math.max(A.h, B.h);
    let inter = 0, union = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      // centred across, bottoms lined up
      const a = solid(A, x - ((W - A.w) >> 1), y - (H - A.h)), b = solid(B, x - ((W - B.w) >> 1), y - (H - B.h));
      if (a && b) inter++; if (a || b) union++;
    }
    if (!union || inter / union < 0.5) return false;
  }
  return true;
}

/**
 * The part of the image to show: the first non-empty frame (when fw/fh split it into frames), trimmed to its solid
 * pixels. Pictures with no transparency come back whole. Returns { x, y, w, h, cellW, cellH, frames }.
 */
export function showBox(img, fw = img.width, fh = img.height) {
  fw = Math.max(1, Math.min(fw, img.width)); fh = Math.max(1, Math.min(fh, img.height));
  const cols = Math.floor(img.width / fw), rows = Math.floor(img.height / fh), frames = cols * rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const b = contentBox(img, { x: c * fw, y: r * fh, w: fw, h: fh });
    if (b) return { ...b, cellW: fw, cellH: fh, frames };
  }
  return { x: 0, y: 0, w: fw, h: fh, cellW: fw, cellH: fh, frames };
}

/** The pixel grid most of the art is drawn on (16 for "16 px grid"), from the frame sizes, or 0 when there isn't one. */
export function gridGuess(sizes) {
  const small = sizes.filter((s) => s.w <= 128 && s.h <= 128);
  if (small.length < Math.max(3, sizes.length * 0.5)) return 0;
  for (const g of [64, 48, 32, 24, 16, 12, 8]) {
    const ok = small.filter((s) => s.w % g === 0 && s.h % g === 0).length;
    if (ok >= small.length * 0.7) return g;
  }
  return 0;
}

// ---- layout ----------------------------------------------------------------------------------------------------
/** n items spread evenly through a list (keeps the first, never repeats). */
export function spread(list, n) {
  if (list.length <= n) return list.slice();
  return Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]);
}
/** Scale to fit w×h in a box: whole numbers when it grows (crisp pixels), up to maxK; a fraction when it must shrink. */
export function fitScale(w, h, boxW, boxH, maxK = 8) {
  const f = Math.min(boxW / w, boxH / h);
  return f >= 1 ? Math.max(1, Math.min(maxK, Math.floor(f))) : f;
}
const median = (a) => { const s = a.slice().sort((p, q) => p - q); return s.length ? s[s.length >> 1] : 0; };

/**
 * A grid of uniform cells for one preview sheet. items: [{ w, h }]. Returns { width, height, cols, rows, cellW, cellH,
 * top, places: [{ i, x, y, w, h, scale, label: { x, y, w } | null }] }. The top `header` pixels are left for a title band.
 */
export function gridLayout(items, { width = 1280, zoom = 0, maxZoom = 8, gap = 12, pad = 28, header = 96, labels = true, labelH = 20, maxH = Infinity } = {}) {
  const big = median(items.map((s) => Math.max(s.w, s.h)));
  const k = zoom > 0 ? zoom : big > 128 ? Math.min(1, 280 / big) : Math.max(1, Math.min(maxZoom, Math.round(104 / Math.max(1, big))));
  const cw = Math.min(width - pad * 2, Math.ceil(Math.min(Math.max(...items.map((s) => s.w)), big * 1.6) * k));
  const ch = Math.ceil(Math.min(Math.max(...items.map((s) => s.h)), big * 1.6) * k);
  const cellW = Math.max(cw, labels ? 72 : 16) + 12, cellH = ch + 12 + (labels ? labelH : 0);
  const cols = Math.max(1, Math.floor((width - pad * 2 + gap) / (cellW + gap)));
  const fitRows = Math.max(1, Math.floor((maxH - header - pad * 2 + gap) / (cellH + gap)));
  const rows = Math.min(Math.ceil(items.length / cols), fitRows);
  const used = Math.min(cols, items.length), left = Math.floor((width - (used * cellW + (used - 1) * gap)) / 2), top = header + pad;
  const places = [];
  for (let i = 0; i < Math.min(items.length, cols * rows); i++) {
    const c = i % cols, r = Math.floor(i / cols), s = items[i];
    const x0 = left + c * (cellW + gap), y0 = top + r * (cellH + gap);
    const sc = fitScale(s.w, s.h, cellW - 12, ch, zoom > 0 ? zoom : k >= 1 ? k : 1);
    const w = Math.round(s.w * sc), h = Math.round(s.h * sc);
    places.push({ i, cell: { x: x0, y: y0, w: cellW, h: cellH }, x: x0 + Math.floor((cellW - w) / 2), y: y0 + 6 + Math.floor((ch - h) / 2),
      w, h, scale: sc, label: labels ? { x: x0 + 6, y: y0 + 6 + ch + 4, w: cellW - 12 } : null });
  }
  return { width, height: top + rows * cellH + Math.max(0, rows - 1) * gap + pad, cols, rows, cellW, cellH, top, shown: places.length, places };
}

/**
 * The cover: one row per chosen group, sprites spread across each row at the biggest whole-number scale that fits,
 * above a title band. rows: [[{ w, h }]] (items already in order). Returns { places: [{ row, i, x, y, w, h, scale }], band }.
 */
export function coverLayout(rows, { w = COVER.w, h = COVER.h, band = 120, pad = 12, gap = 8, minPerRow = 5 } = {}) {
  rows = rows.filter((r) => r.length);
  const places = [], area = h - band - pad * 2, rowH = rows.length ? (area - gap * (rows.length - 1)) / rows.length : 0;
  rows.forEach((items, ri) => {
    const big = Math.max(...items.map((s) => Math.max(s.w, s.h)));
    const want = Math.min(items.length, minPerRow);
    // largest scale where at least `want` sprites fit across the row
    let k = fitScale(big, big, rowH, rowH, 8);
    const across = (kk) => Math.floor((w - pad * 2 + gap) / (big * kk + gap));
    while (k > 1 && across(k) < want) k = Number.isInteger(k) ? k - 1 : k * 0.9;
    if (across(k) < want) k = Math.min(k, (w - pad * 2 - gap * (want - 1)) / want / big);
    // a tall row (a square or wide cover with few groups) takes more than one line of sprites
    let perLine = Math.min(items.length, Math.max(1, across(k)));
    const lines = Math.max(1, Math.min(Math.floor((rowH + gap) / (big * k + gap)), Math.ceil(items.length / perLine)));
    const pick = spread(items.map((s, i) => ({ ...s, i })), Math.min(items.length, perLine * lines));
    perLine = Math.ceil(pick.length / lines);   // share them out evenly: 3 + 3, not 5 + 1
    const lineH = (rowH - gap * (lines - 1)) / lines, y0 = pad + ri * (rowH + gap);
    pick.forEach((s, j) => {
      const line = Math.floor(j / perLine), inLine = Math.min(perLine, pick.length - line * perLine), slot = (w - pad * 2) / inLine;
      const sc = fitScale(s.w, s.h, Math.min(slot - gap, big * k), Math.min(lineH, big * k), 8);
      const ww = Math.round(s.w * sc), hh = Math.round(s.h * sc), ly = y0 + line * (lineH + gap);
      places.push({ row: ri, i: s.i, x: Math.round(pad + (j % perLine) * slot + (slot - ww) / 2), y: Math.round(ly + (lineH - hh) / 2), w: ww, h: hh, scale: sc });
    });
  });
  return { places, band: { x: 0, y: h - band, w, h: band } };
}

/**
 * The animated preview: every animation sheet's cell, side by side at one whole-number scale, as many rows as needed.
 * cells: [{ w, h }] (frame size). Returns { width, height, places: [{ i, x, y, w, h, k }] }.
 */
export function gifLayout(cells, { width = 630, pad = 16, gap = 12, maxK = 6, maxH = 630 } = {}) {
  if (!cells.length) return { width, height: 0, places: [] };
  const big = Math.max(...cells.map((s) => Math.max(s.w, s.h)));
  let k = Math.max(1, Math.min(maxK, Math.floor((width - pad * 2) / big)));
  const fit = (kk) => {
    const places = []; let x = pad, y = pad, rowH = 0;
    cells.forEach((s, i) => {
      const w = s.w * kk, h = s.h * kk;
      if (x > pad && x + w > width - pad) { x = pad; y += rowH + gap; rowH = 0; }
      places.push({ i, x, y, w, h, k: kk }); x += w + gap; rowH = Math.max(rowH, h);
    });
    return { width, height: y + rowH + pad, places };
  };
  let L = fit(k);
  while (k > 1 && L.height > maxH) L = fit(--k);
  // centre each row
  const rows = new Map();
  for (const p of L.places) (rows.get(p.y) || rows.set(p.y, []).get(p.y)).push(p);
  for (const r of rows.values()) { const last = r[r.length - 1], shift = Math.floor((width - pad - (last.x + last.w)) / 2); for (const p of r) p.x += shift; }
  return L;
}

/** Pages of a contact sheet: every sprite, small and labelled, split so no page is taller than maxH. */
export function contactPages(items, { width = 1280, maxH = 2400, header = 72 } = {}) {
  const pages = [];
  let start = 0;
  while (start < items.length) {
    const lay = gridLayout(items.slice(start), { width, maxZoom: 2, header, labels: true, maxH, pad: 20, gap: 8 });
    lay.places.forEach((p) => (p.i += start));
    pages.push(lay);
    start += Math.max(1, lay.shown);
  }
  return pages;
}

// ---- words ---------------------------------------------------------------------------------------------------------
export function subtitle({ total, grid, kind = "Game Asset Pack" }) {
  return [kind, `${total} ${total === 1 ? "sprite" : "sprites"}`, grid ? `${grid} px grid` : ""].filter(Boolean).join("  |  ");
}

/** A plain-text listing to paste into an itch.io page: what's inside, by group, with sizes and the file list. */
export function listingText({ title, groups, grid, files, sizes }) {
  const total = groups.reduce((s, g) => s + g.count, 0);
  const lines = [title, "=".repeat(Math.min(60, title.length)), "",
    `${total} ${total === 1 ? "image" : "images"} in ${groups.length} ${groups.length === 1 ? "group" : "groups"}${grid ? `, drawn on a ${grid} px grid` : ""}.`
      + (sizes?.length > 1 ? ` Each one comes in ${sizes.length} sizes: ${sizes.join(", ")}.` : ""), "",
    "WHAT'S INSIDE"];
  for (const g of groups) {
    const sizes = [...new Set(g.sizes)].slice(0, 4).join(", ");
    lines.push(`- ${g.label}: ${g.count}${g.animated ? ` (${g.animated} animated sheets)` : ""}${sizes ? `  [${sizes}${new Set(g.sizes).size > 4 ? ", ..." : ""}]` : ""}`);
  }
  lines.push("", "FORMAT", "- PNG with transparent backgrounds", "- Pixel art: scale by whole numbers (2x, 3x, 4x) with nearest-neighbour / Point filtering to keep it crisp");
  if (files?.length) { lines.push("", "FILES"); for (const f of files) lines.push(`  ${f}`); }
  return lines.join("\n") + "\n";
}
