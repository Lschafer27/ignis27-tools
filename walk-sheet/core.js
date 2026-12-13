// Walk Sheet Studio: the logic, with no DOM. Images are plain { width, height, data } objects (RGBA bytes), the same
// shape as a canvas ImageData, so everything here runs (and is tested) in Node. MIT licence, Ignis27 Studios.

export const DIRS = ["down", "left", "right", "up"];

// Row orders used by common engines and sprite bases. Each lists the direction of row 0, row 1 ...
export const LAYOUTS = {
  "rpg": { label: "RPG Maker style (down, left, right, up)", order: ["down", "left", "right", "up"] },
  "lpc": { label: "LPC / Godot demos (up, left, down, right)", order: ["up", "left", "down", "right"] },
  "clock": { label: "Clockwise from down (down, left, up, right)", order: ["down", "left", "up", "right"] },
  "rlud": { label: "Right, left, up, down", order: ["right", "left", "up", "down"] },
};

export function blank(width, height) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

/** Copy a w*h block from src at (sx, sy) into dst at (dx, dy); parts outside either image are skipped. */
export function blit(src, sx, sy, w, h, dst, dx, dy, flip = false) {
  for (let y = 0; y < h; y++) {
    const ty = dy + y, fy = sy + y;
    if (ty < 0 || ty >= dst.height || fy < 0 || fy >= src.height) continue;
    for (let x = 0; x < w; x++) {
      const tx = dx + x, fx = sx + (flip ? w - 1 - x : x);
      if (tx < 0 || tx >= dst.width || fx < 0 || fx >= src.width) continue;
      const si = (fy * src.width + fx) * 4, di = (ty * dst.width + tx) * 4;
      dst.data[di] = src.data[si]; dst.data[di + 1] = src.data[si + 1]; dst.data[di + 2] = src.data[si + 2]; dst.data[di + 3] = src.data[si + 3];
    }
  }
}

// ---- the grid ----------------------------------------------------------------------------------------------------
/** How many frames fit, given frame size, an outer offset and the gap between frames. */
export function grid(img, g) {
  const fw = Math.max(1, g.fw | 0), fh = Math.max(1, g.fh | 0), ox = g.ox | 0, oy = g.oy | 0, gx = g.gx | 0, gy = g.gy | 0;
  const cols = Math.max(0, Math.floor((img.width - ox + gx) / (fw + gx)));
  const rows = Math.max(0, Math.floor((img.height - oy + gy) / (fh + gy)));
  return { fw, fh, ox, oy, gx, gy, cols, rows };
}

export function frameRect(gr, row, col) {
  return { x: gr.ox + col * (gr.fw + gr.gx), y: gr.oy + row * (gr.fh + gr.gy), w: gr.fw, h: gr.fh };
}

export function frame(img, gr, row, col, flip = false) {
  const r = frameRect(gr, row, col), out = blank(r.w, r.h);
  blit(img, r.x, r.y, r.w, r.h, out, 0, 0, flip);
  return out;
}

export function isEmpty(f, alphaMin = 8) {
  for (let i = 3; i < f.data.length; i += 4) if (f.data[i] >= alphaMin) return false;
  return true;
}

/** Frames per row that hold something (trailing empty cells are dropped, so a 3-frame row in a 4-wide sheet reads 3). */
export function usedCols(img, gr, row) {
  let n = 0;
  for (let c = 0; c < gr.cols; c++) if (!isEmpty(frame(img, gr, row, c))) n = c + 1;
  return n;
}

// ---- guessing the frame size -------------------------------------------------------------------------------------
/** Spacing of the transparent gutters along one axis, or 0 when there are none (frames packed edge to edge). */
export function gutterPeriod(occ) {
  const starts = [];
  for (let i = 0; i < occ.length; i++) if (occ[i] && (i === 0 || !occ[i - 1])) starts.push(i);
  if (starts.length < 2) return 0;
  const d = [];
  for (let i = 1; i < starts.length; i++) d.push(starts[i] - starts[i - 1]);
  d.sort((a, b) => a - b);
  const med = d[d.length >> 1];
  // the spacing must be steady; sprites with gaps inside them (arms, legs) make it ragged
  return d.every((v) => Math.abs(v - med) <= Math.max(1, med * 0.08)) ? med : 0;
}

/**
 * Like gutterPeriod, but forgiving: hand-placed frames drift a few pixels (spacings of 62-65 px on a 64 px grid), so the
 * median spacing is snapped to the size that divides the sheet into whole frames, and accepted when every frame start
 * sits within a fifth of a frame of that grid. Returns 0 when there is no such grid.
 */
export function snapPeriod(occ) {
  const len = occ.length, starts = [];
  for (let i = 0; i < len; i++) if (occ[i] && (i === 0 || !occ[i - 1])) starts.push(i);
  if (starts.length < 2) return 0;
  const d = [];
  for (let i = 1; i < starts.length; i++) d.push(starts[i] - starts[i - 1]);
  d.sort((a, b) => a - b);
  const med = d[d.length >> 1], n = Math.round(len / med);
  if (n < 2 || len % n) return 0;
  const p = len / n;
  if (Math.abs(p - med) / p > 0.12 || starts.length > n) return 0;
  return starts.every((s) => { const k = (s - starts[0]) / p; return Math.abs(k - Math.round(k)) <= 0.2; }) ? p : 0;
}

/** The sprite's bounding box in a frame, or null if it is empty. */
function box(f) {
  let x0 = f.width, y0 = f.height, x1 = -1, y1 = -1;
  for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++)
    if (f.data[(y * f.width + x) * 4 + 3] >= 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

/** How different frame A is from frame B flipped left-right, with the two sprites lined up by their bounding boxes (0 = mirror twins). */
export function mirrorDiff(A, B) {
  const a = box(A), b = box(B);
  if (!a || !b) return 1;
  let d = 0, n = 0;
  for (let y = a.y0; y <= a.y1; y++) for (let x = a.x0; x <= a.x1; x++) {
    const bx = b.x1 - (x - a.x0), by = y - a.y0 + b.y0;
    const ia = (y * A.width + x) * 4, ib = (by * B.width + bx) * 4;
    const oa = A.data[ia + 3] >= 128, ob = bx >= 0 && by >= 0 && bx < B.width && by < B.height && B.data[ib + 3] >= 128;
    if (!oa && !ob) continue;
    n++;
    d += oa !== ob ? 1 : (Math.abs(A.data[ia] - B.data[ib]) + Math.abs(A.data[ia + 1] - B.data[ib + 1]) + Math.abs(A.data[ia + 2] - B.data[ib + 2])) / 765;
  }
  return n ? d / n : 1;
}

/**
 * Which rows face which way, for a 4-row sheet. The two side views are mirror images of each other, and nothing else on
 * the sheet is, so the pair of rows that mirror best are left and right. Which of them is left, and which of the other
 * two rows is down, can't be read reliably from pixels, so the usual conventions fill that in:
 * side rows 2+3 -> down, up, left, right; 1+2 -> down, left, right, up (RPG Maker); 1+3 -> up, left, down, right (LPC);
 * 0+1 -> left, right, down, up. Returns { assign: { down: row, ... }, why } or null when no pair stands out.
 */
export function guessRows(img, gr) {
  if (gr.rows !== 4 || gr.cols < 1) return null;
  const F = [0, 1, 2, 3].map((r) => frame(img, gr, r, 0));
  const pairs = [];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) pairs.push({ i, j, d: mirrorDiff(F[i], F[j]) });
  pairs.sort((p, q) => p.d - q.d);
  const [best, next] = pairs;
  if (best.d > 0.2 || next.d < best.d * 2) return null;
  // side views are profiles, lopsided on their own; two symmetric front views would "mirror" each other too
  const self = (f) => mirrorDiff(f, f);
  if (Math.min(self(F[best.i]), self(F[best.j])) < Math.max(0.05, best.d * 2)) return null;
  const ORDERS = { "2,3": ["down", "up", "left", "right"], "1,2": ["down", "left", "right", "up"], "1,3": ["up", "left", "down", "right"],
    "0,1": ["left", "right", "down", "up"], "0,2": ["left", "down", "right", "up"], "0,3": ["left", "down", "up", "right"] };
  const order = ORDERS[`${best.i},${best.j}`], assign = {};
  order.forEach((d, r) => (assign[d] = r));
  return { assign, why: `rows ${best.i + 1} and ${best.j + 1} are mirror images, so they are the side views` };
}

/** The frame side, from the other side's size: the same size if it divides the sheet, else the closest whole division. */
function pickSide(len, other) {
  if (len % other === 0) return other;
  let best = 0;
  for (let n = 1; n <= 16; n++) if (len % n === 0 && len / n >= 8 && (!best || Math.abs(len / n - other) < Math.abs(best - other))) best = len / n;
  return best;
}

const COMMON = [[3, 4], [4, 4], [6, 4], [8, 4], [9, 4], [12, 4], [4, 8], [3, 8], [6, 8], [8, 8], [4, 1], [6, 1], [8, 1]];

/**
 * Guess frame width and height. First from transparent gutters between frames (an even spacing in both directions);
 * then from common layouts (3x4, 4x4, 6x4, 8x4, 9x4 ...) that divide the sheet exactly and give frames about as tall as
 * a walking character. Returns { fw, fh, why }.
 */
export function guessFrame(img) {
  const colOcc = new Array(img.width).fill(false), rowOcc = new Array(img.height).fill(false);
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++)
      if (img.data[(y * img.width + x) * 4 + 3] >= 8) { colOcc[x] = true; rowOcc[y] = true; }
  // an exact, even spacing first; else one that drifts a little, snapped to a size that divides the sheet
  const period = (occ, len) => { const g = gutterPeriod(occ); return g && len % g === 0 ? g : snapPeriod(occ); };
  const px = period(colOcc, img.width), py = period(rowOcc, img.height);
  if (px >= 8 && py >= 8) return { fw: px, fh: py, why: "from the empty space between frames" };
  // only one way is clear (a single row, or ragged rows): trust it and look for the other among whole divisions
  const sx = px >= 8 ? px : 0, sy = py >= 8 ? py : 0;
  if (sx || sy) {
    const fw = sx || pickSide(img.width, sy), fh = sy || pickSide(img.height, sx);
    if (fw && fh) return { fw, fh, why: "from the empty space between frames" };
  }
  let best = null;
  for (const [c, r] of COMMON) {
    if (img.width % c || img.height % r) continue;
    const fw = img.width / c, fh = img.height / r;
    if (fw < 8 || fh < 8) continue;
    const ratio = fh / fw;
    const score = -Math.abs(Math.log(ratio / 1.25)) - (r === 4 ? 0 : 0.15);   // walkers are a bit taller than wide; 4 rows = 4 directions
    if (!best || score > best.score) best = { fw, fh, score, why: `${c} frames by ${r} rows fits the sheet exactly` };
  }
  if (best) return { fw: best.fw, fh: best.fh, why: best.why };
  return { fw: img.width, fh: img.height, why: "no grid found: one frame" };
}

// ---- mirroring ---------------------------------------------------------------------------------------------------
/**
 * How lopsided a frame is: the share of its solid pixels whose mirror twin (flipped about the sprite's own centre) is a
 * clearly different colour or empty. Use it on the FRONT and BACK views: a side view is lopsided by nature (it is a
 * profile), but a front view that is not symmetric means the character carries something on one side (a bag strap,
 * sword hand, eye patch, side parting), and a mirrored left/right row will show it on the wrong side.
 */
export function asymmetry(f) {
  let minX = f.width, maxX = -1;
  for (let y = 0; y < f.height; y++)
    for (let x = 0; x < f.width; x++)
      if (f.data[(y * f.width + x) * 4 + 3] >= 128) { if (x < minX) minX = x; if (x > maxX) maxX = x; }
  if (maxX < 0) return 0;
  let solid = 0, off = 0;
  for (let y = 0; y < f.height; y++)
    for (let x = minX; x <= maxX; x++) {
      const i = (y * f.width + x) * 4;
      if (f.data[i + 3] < 128) continue;
      solid++;
      const j = (y * f.width + (minX + maxX - x)) * 4;
      if (f.data[j + 3] < 128) { off++; continue; }
      const d = Math.abs(f.data[i] - f.data[j]) + Math.abs(f.data[i + 1] - f.data[j + 1]) + Math.abs(f.data[i + 2] - f.data[j + 2]);
      if (d > 90) off++;
    }
  return solid ? off / solid : 0;
}

/** A front or back view more lopsided than this has one-sided details worth checking after mirroring. */
export const ASYM_WARN = 0.06;

/**
 * How one-sided the character is, from the down and up rows (the views that should be symmetric). Each row counts
 * its MOST symmetric frame, usually the standing pose: a lifted leg mid-step is lopsided too, but only for a frame,
 * while a strap or a sword hand is there in every one.
 */
export function oneSided(img, gr, assigned) {
  let worst = 0;
  for (const d of ["down", "up"]) {
    const r = assigned[d];
    if (r == null || r < 0) continue;
    const n = Math.max(1, usedCols(img, gr, r));
    let best = Infinity;
    for (let c = 0; c < n; c++) best = Math.min(best, asymmetry(frame(img, gr, r, c)));
    worst = Math.max(worst, best);
  }
  return worst;
}

// ---- building the output sheet -----------------------------------------------------------------------------------
/**
 * plan: for each output row in order, { dir, src: source row index, flip: bool } (src -1 = leave empty).
 * opts: { frames: frames per row, outW, outH: output frame size (>= source; the sprite keeps its bottom-centre),
 *         pad: transparent pixels around every frame (stops engines bleeding neighbours into each other) }
 */
export function buildSheet(img, gr, plan, opts = {}) {
  const frames = Math.max(1, opts.frames || gr.cols), pad = Math.max(0, opts.pad | 0);
  const outW = Math.max(gr.fw, opts.outW | 0), outH = Math.max(gr.fh, opts.outH | 0);
  const cellW = outW + pad * 2, cellH = outH + pad * 2;
  const sheet = blank(cellW * frames, cellH * plan.length);
  const rects = [];
  const dx0 = Math.floor((outW - gr.fw) / 2), dy0 = outH - gr.fh;   // bottom-centre: feet stay on the same line
  plan.forEach((p, r) => {
    for (let c = 0; c < frames; c++) {
      const x = c * cellW + pad, y = r * cellH + pad;
      rects.push({ name: `walk_${p.dir}_${c}`, dir: p.dir, index: c, x, y, w: outW, h: outH });
      if (p.src < 0 || c >= gr.cols) continue;
      const s = frameRect(gr, p.src, c);
      blit(img, s.x, s.y, s.w, s.h, sheet, x + dx0, y + dy0, !!p.flip);
    }
  });
  return { sheet, rects, frameW: outW, frameH: outH, pad, frames, rows: plan.length };
}

/**
 * Fill in a plan: every direction in `order` gets the source row the user assigned to it; a missing left or right
 * borrows the opposite row mirrored. Returns { plan, notes } where notes say what was mirrored or missing.
 */
export function makePlan(order, assigned) {
  const notes = [], plan = [];
  const OPP = { left: "right", right: "left" };
  for (const dir of order) {
    if (assigned[dir] != null && assigned[dir] >= 0) { plan.push({ dir, src: assigned[dir], flip: false }); continue; }
    const o = OPP[dir];
    if (o && assigned[o] != null && assigned[o] >= 0) {
      plan.push({ dir, src: assigned[o], flip: true, mirrored: true });
      notes.push(`${dir} is the ${o} row mirrored`);
    } else {
      plan.push({ dir, src: -1, flip: false });
      notes.push(`no ${dir} row: left empty`);
    }
  }
  return { plan, notes };
}

// ---- metadata and import notes -----------------------------------------------------------------------------------
/** TexturePacker-style JSON hash (read by Phaser, PixiJS, Godot importers and most sprite tools). */
export function sheetJson(built, name) {
  const frames = {};
  for (const r of built.rects)
    frames[`${name}_${r.name}`] = { frame: { x: r.x, y: r.y, w: r.w, h: r.h }, rotated: false, trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: r.w, h: r.h }, sourceSize: { w: r.w, h: r.h }, pivot: { x: 0.5, y: 1 } };
  const animations = {};
  for (const r of built.rects) (animations[`walk_${r.dir}`] ||= []).push(`${name}_${r.name}`);
  return { frames, animations,
    meta: { app: "Ignis27 Walk Sheet Studio", version: "0.1", image: `${name}.png`, format: "RGBA8888",
      size: { w: built.sheet.width, h: built.sheet.height }, scale: "1" } };
}

export function importNotes(built, name, order) {
  const W = built.frameW, H = built.frameH, P = built.pad;
  const rowsTxt = order.map((d, i) => `  row ${i}: ${d}`).join("\n");
  return `${name}.png  -  ${built.frames} frames x ${built.rows} rows, each frame ${W}x${H}` + (P ? `, ${P}px padding around every frame` : "") + `
Rows (top to bottom):
${rowsTxt}
Pivot: bottom centre (the feet). Every frame keeps the feet on the same line.

UNITY
  Texture Type: Sprite (2D and UI)    Sprite Mode: Multiple    Filter Mode: Point (no filter)    Compression: None
  Pixels Per Unit: your tile size (often 16 or 32)
  Sprite Editor > Slice > Grid By Cell Size: ${W} x ${H}` + (P ? `, Offset ${P} x ${P}, Padding ${P * 2} x ${P * 2}` : "") + `, Pivot: Bottom
  Then drag each row's frames into the scene to make a walk_<direction> animation clip.

GODOT 4
  Import: Filter off (Project Settings > Rendering > Textures > Default Texture Filter: Nearest)
  Sprite2D: Hframes ${built.frames}, Vframes ${built.rows}` + (P ? `   (padding: use AnimatedSprite2D + SpriteFrames "Add frames from sprite sheet" with separation ${P * 2} and offset ${P})` : "") + `
  Frame index = row * ${built.frames} + column. Offset y = -${H / 2} keeps the feet on the node's origin.

OTHERS (GameMaker, Phaser, PixiJS, LÖVE ...)
  ${name}.json lists every frame rectangle by name (walk_<direction>_<n>) and an animations table, in the common
  TexturePacker "hash" format. Turn smoothing / interpolation off for crisp pixels.
`;
}
