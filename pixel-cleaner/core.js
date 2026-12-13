// Pixel Grid Cleaner: core image logic. No DOM, so it runs in the browser and under `node --test`.
// An image is { w, h, d } with d an RGBA Uint8ClampedArray (the same layout as canvas ImageData).
// MIT licence, Ignis27 Studios.

export function makeImage(w, h) {
  return { w, h, d: new Uint8ClampedArray(w * h * 4) };
}

const dist = (d, i, r, g, b) => Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b);

// ---- background removal ------------------------------------------------------------------------------------------
/** Flood fill from the border: a pixel joins the background when it is close to the neighbour it was reached from
 *  (follows soft gradients) and not too far from the border colour. Then keeps the largest shape plus any shape at least
 *  `keep` of its size (flames, loose leaves). Pixels that were already transparent stay transparent. */
export function cutOut(img, { step = 34, far = 120, keep = 0.12 } = {}) {
  const { w, h, d } = img;
  const n = w * h, bg = new Uint8Array(n), q = new Int32Array(n);
  const border = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const clear = border.filter((p) => d[p * 4 + 3] < 128).length;
  if (clear > border.length * 0.8) far = -1;   // already cut out: trust alpha (a colour flood would eat dark outlines)
  const med = (c) => border.map((p) => d[p * 4 + c]).sort((a, b) => a - b)[border.length >> 1];
  const rr = med(0), rg = med(1), rb = med(2);
  let head = 0, tail = 0;
  for (const p of border) {
    if (bg[p]) continue;
    const i = p * 4;
    if (d[i + 3] < 128 || dist(d, i, rr, rg, rb) < far) { bg[p] = 1; q[tail++] = p; }
  }
  while (head < tail) {
    const p = q[head++], x = p % w, i = p * 4;
    const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w];
    for (const m of nb) {
      if (m < 0 || m >= n || bg[m]) continue;
      const j = m * 4;
      if (d[j + 3] < 128 || (dist(d, j, d[i], d[i + 1], d[i + 2]) < step && dist(d, j, rr, rg, rb) < far)) { bg[m] = 1; q[tail++] = m; }
    }
  }
  for (let p = 0; p < n; p++) if (d[p * 4 + 3] < 128) bg[p] = 1;
  const out = makeImage(w, h);
  const blobs = islands(bg, w, h);
  const big = blobs.reduce((a, b) => Math.max(a, b.length), 0);
  for (const b of blobs) {
    if (b.length < big * keep) continue;
    for (const p of b) { const i = p * 4; out.d[i] = d[i]; out.d[i + 1] = d[i + 1]; out.d[i + 2] = d[i + 2]; out.d[i + 3] = 255; }
  }
  return out;
}

/** Background removal on the cleaned grid (one pixel per cell). Each cell already holds one crisp palette colour, so a
 *  dark outline and a dark background are told apart by colour alone, with no blurred edge to creep along. Floods from
 *  the border through cells close to the border's commonest colour, then keeps the largest shape plus any shape at
 *  least `keep` of its size. */
export function cutCells(img, { near = 40, keep = 0.12 } = {}) {
  const { w, h, d } = img, n = w * h, bg = new Uint8Array(n), q = new Int32Array(n);
  const border = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const tally = new Map();
  for (const p of border) { const i = p * 4; if (d[i + 3] < 128) continue; const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; tally.set(k, (tally.get(k) || 0) + 1); }
  let key = -1, most = 0;
  for (const [k, c] of tally) if (c > most) { most = c; key = k; }
  const rr = key >> 16, rg = (key >> 8) & 255, rb = key & 255;
  const isBg = (p) => { const i = p * 4; return d[i + 3] < 128 || (key >= 0 && dist(d, i, rr, rg, rb) < near); };
  let head = 0, tail = 0;
  for (const p of border) if (!bg[p] && isBg(p)) { bg[p] = 1; q[tail++] = p; }
  while (head < tail) {
    const p = q[head++], x = p % w;
    for (const m of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (m >= 0 && m < n && !bg[m] && isBg(m)) { bg[m] = 1; q[tail++] = m; }
  }
  for (let p = 0; p < n; p++) if (d[p * 4 + 3] < 128) bg[p] = 1;
  // Peel the halo: a rim cell that sits on a dark outline and is a blend of it and the background (a blurred edge the
  // cell vote caught) goes too. One layer, and only against dark outlines, so light details of unoutlined art stay.
  if (key >= 0) {
    const luma = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2], bgL = 0.299 * rr + 0.587 * rg + 0.114 * rb, peel = [];
    for (let p = 0; p < n; p++) {
      if (bg[p]) continue;
      const x = p % w, nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w].filter((m) => m >= 0 && m < n);
      if (!nb.some((m) => bg[m])) continue;
      const i = p * 4;
      for (const m of nb) {
        const j = m * 4;
        if (bg[m] || luma(j) >= 70 || bgL < luma(j) + 100) continue;
        // where c falls on the line from the background colour to the outline colour, and how far off the line
        const v = [d[j] - rr, d[j + 1] - rg, d[j + 2] - rb], u = [d[i] - rr, d[i + 1] - rg, d[i + 2] - rb];
        const vv = v[0] * v[0] + v[1] * v[1] + v[2] * v[2], t = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / vv;
        const off = Math.hypot(u[0] - t * v[0], u[1] - t * v[1], u[2] - t * v[2]);
        if (t > 0.05 && t < 0.75 && off < 30) { peel.push(p); break; }
      }
    }
    for (const p of peel) bg[p] = 1;
  }
  const out = makeImage(w, h), blobs = islands(bg, w, h), big = blobs.reduce((a, b) => Math.max(a, b.length), 0);
  for (const b of blobs) {
    if (b.length < big * keep) continue;
    for (const p of b) { const i = p * 4; out.d[i] = d[i]; out.d[i + 1] = d[i + 1]; out.d[i + 2] = d[i + 2]; out.d[i + 3] = 255; }
  }
  return out;
}

/** 8-connected groups of cells where empty[p] == 0. */
function islands(empty, w, h) {
  const n = w * h, seen = new Uint8Array(n), q = new Int32Array(n), blobs = [];
  for (let s = 0; s < n; s++) {
    if (empty[s] || seen[s]) continue;
    let head = 0, tail = 0; q[tail++] = s; seen[s] = 1;
    const blob = [];
    while (head < tail) {
      const p = q[head++]; blob.push(p);
      const x = p % w, y = (p - x) / w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if ((dx || dy) && nx >= 0 && nx < w && ny >= 0 && ny < h) {
          const m = ny * w + nx;
          if (!empty[m] && !seen[m]) { seen[m] = 1; q[tail++] = m; }
        }
      }
    }
    blobs.push(blob);
  }
  return blobs;
}

// ---- grid detection ----------------------------------------------------------------------------------------------
/** Finds the hidden pixel grid in upscaled or AI-made pixel art. Builds an edge-strength signal per column and per row,
 *  then scores every cell size from 2 px up in 0.05 px steps, with every offset, by how well the edges line up with a
 *  comb of grid lines (a correlation: a comb at twice the true size misses half the edges, one at half the size puts
 *  teeth on flat colour, so both score lower). Pixels are square, so both axes are scored at the same size and the
 *  weaker axis counts, and a sprite is at least 8 cells across, so bigger "cells" (the sprite's own outline) are not
 *  tried. Returns { sx, ox, sy, oy, conf, agreed }; see gridOk for when the answer is good enough to use. */
export const GRID_MIN = 0.45;   // calibrated: real grids 0.48-0.95, paintings <= 0.29, pure noise 0.41

export function detectGrid(img) {
  const { w, h, d } = img;
  const col = new Float64Array(w), row = new Float64Array(h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (d[i + 3] < 128) continue;
    if (x > 0 && d[i - 1] >= 128) col[x] += dist(d, i - 4, d[i], d[i + 1], d[i + 2]);
    if (y > 0 && d[i - w * 4 + 3] >= 128) row[y] += dist(d, i - w * 4, d[i], d[i + 1], d[i + 2]);
  }
  // the largest size worth trying: a quarter of the image, and an eighth of the sprite (its opaque box)
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] >= 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const hi = Math.max(2, Math.min(64, Math.min(w, h) / 4, Math.min(x1 - x0 + 1, y1 - y0 + 1) / 8));
  let best = { s: 1, ox: 0, oy: 0, conf: 0 };
  for (let s = 2; s <= hi + 1e-9; s += 0.05) {
    const x = scan(col, s), y = scan(row, s), c = Math.min(x.conf, y.conf);
    if (c > best.conf) best = { s: Math.round(s * 100) / 100, ox: x.o, oy: y.o, conf: c };
  }
  const X = { s: best.s, o: best.ox, conf: best.conf }, Y = { s: best.s, o: best.oy, conf: best.conf };
  // Blurred or JPEG-soft art scores low even at the right size. Then the cells must really be flat: colour spread inside
  // them has to be well below the spread inside cells shifted half a cell (noise and paintings come out about even).
  let agreed = false;
  if (best.conf < GRID_MIN && best.s >= 2) {
    const flat = cellSpread(img, best.s, X.o, Y.o) / Math.max(1e-6, cellSpread(img, best.s, X.o + best.s / 2, Y.o + best.s / 2));
    agreed = best.conf >= GRID_AGREE && flat <= GRID_FLAT;
  }
  return { sx: X.s, ox: X.o, sy: Y.s, oy: Y.o, conf: Math.min(X.conf, Y.conf), agreed };
}

/** Mean colour variance inside the cells of a grid (opaque pixels only). */
function cellSpread(img, s, ox, oy) {
  const { w, h, d } = img;
  const cx = Math.ceil(w / s) + 2, cy = Math.ceil(h / s) + 2, n = cx * cy;
  const sum = new Float64Array(n * 3), sq = new Float64Array(n), cnt = new Uint32Array(n);
  ox %= s; oy %= s;
  for (let y = 0; y < h; y++) {
    const ty = Math.floor((y - oy) / s) + 1;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 128) continue;
      const c = ty * cx + Math.floor((x - ox) / s) + 1;
      sum[c * 3] += d[i]; sum[c * 3 + 1] += d[i + 1]; sum[c * 3 + 2] += d[i + 2];
      sq[c] += d[i] * d[i] + d[i + 1] * d[i + 1] + d[i + 2] * d[i + 2]; cnt[c]++;
    }
  }
  let v = 0, m = 0;
  for (let c = 0; c < n; c++) {
    if (cnt[c] < 2) continue;
    const k = cnt[c];
    v += sq[c] - (sum[c * 3] ** 2 + sum[c * 3 + 1] ** 2 + sum[c * 3 + 2] ** 2) / k; m += k;
  }
  return m ? v / m : 0;
}

/** The lower bar for a soft grid whose cells are flat (see detectGrid). */
export const GRID_AGREE = 0.15;
export const GRID_FLAT = 0.7;   // calibrated: soft real grids 0.36-0.40, noise and paintings 0.99-1.00
/** True when detectGrid's answer is good enough to use. */
export const gridOk = (g) => g.sx >= 2 && Math.abs(g.sx / g.sy - 1) < 0.15 && (g.conf >= GRID_MIN || g.agreed);

/** How well a comb of grid lines `s` apart fits an edge signal, at its best offset: { o, conf }. */
const _stats = new WeakMap();
function scan(sig, s) {
  let st = _stats.get(sig);
  if (!st) {
    let total = 0, sq = 0; const n = sig.length;
    for (let i = 1; i < n; i++) { total += sig[i]; sq += sig[i] * sig[i]; }
    const m = n - 1; st = { total, m, sd: Math.sqrt(Math.max(1e-9, sq / m - (total / m) ** 2)) }; _stats.set(sig, st);
  }
  const { total, m, sd } = st, n = sig.length;
  let best = -1, bestO = 0;
  for (let o = 0; o < s; o += 0.5) {
    let sum = 0, cnt = 0, last = -1;
    for (let p = o; p < n; p += s) { const k = Math.round(p); if (k >= 1 && k < n && k !== last) { sum += sig[k]; cnt++; last = k; } }
    if (!cnt || cnt >= m) continue;
    const pr = cnt / m, on = sum / cnt, off = (total - sum) / (m - cnt);
    const sc = (on - off) * Math.sqrt(pr * (1 - pr)) / sd * (1 - 0.004 * Math.abs(s - Math.round(s)) - 0.002 * Math.abs(o - Math.round(o)));
    if (sc > best) { best = sc; bestO = o; }
  }
  return { o: bestO, conf: best };
}

// ---- palette -----------------------------------------------------------------------------------------------------
/** Median cut over the opaque pixels (sampled to at most 60k). Returns [[r,g,b], ...] with at most k colours. */
export function medianCut(img, k) {
  const { d } = img, n = img.w * img.h;
  const stride = Math.max(1, Math.floor(n / 60000));
  const px = [];
  for (let p = 0; p < n; p += stride) { const i = p * 4; if (d[i + 3] >= 128) px.push([d[i], d[i + 1], d[i + 2]]); }
  if (!px.length) return [[0, 0, 0]];
  let boxes = [px];
  // split the box with the most squared error, along its widest channel (count-weighted range would waste splits on
  // the noise inside one big flat colour)
  const range = (b) => {
    let sse = 0, best = -1, ch = 0;
    for (let c = 0; c < 3; c++) {
      let mn = 255, mx = 0, m = 0;
      for (const v of b) { if (v[c] < mn) mn = v[c]; if (v[c] > mx) mx = v[c]; m += v[c]; }
      m /= b.length;
      for (const v of b) sse += (v[c] - m) * (v[c] - m);
      if (mx - mn > best) { best = mx - mn; ch = c; }
    }
    return [sse, ch];
  };
  while (boxes.length < k) {
    let pick = -1, score = 0, ch = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      const [s, c] = range(b);
      if (s > score) { score = s; pick = i; ch = c; }
    });
    if (pick < 0 || score === 0) break;
    // split at the channel's mean, not the median: a median index can land inside one colour cluster
    const b = boxes[pick], m = b.reduce((a, v) => a + v[ch], 0) / b.length;
    const lo = b.filter((v) => v[ch] < m), hi = b.filter((v) => v[ch] >= m);
    if (!lo.length || !hi.length) { const sb = b.sort((u, v) => u[ch] - v[ch]), mid = sb.length >> 1; boxes.splice(pick, 1, sb.slice(0, mid), sb.slice(mid)); }
    else boxes.splice(pick, 1, lo, hi);
  }
  let pal = boxes.map((b) => {
    const s = [0, 0, 0];
    for (const v of b) { s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; }
    return s.map((x) => x / b.length);
  });
  // a few k-means passes: median cut splits at the middle of a box, which can cut through one colour cluster
  for (let it = 0; it < 6; it++) {
    const sum = pal.map(() => [0, 0, 0, 0]);
    for (const v of px) {
      let best = 1e12, bi = 0;
      for (let i = 0; i < pal.length; i++) {
        const dr = v[0] - pal[i][0], dg = v[1] - pal[i][1], db = v[2] - pal[i][2], e = dr * dr + dg * dg + db * db;
        if (e < best) { best = e; bi = i; }
      }
      const s = sum[bi]; s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; s[3]++;
    }
    pal = pal.map((p, i) => (sum[i][3] ? [sum[i][0] / sum[i][3], sum[i][1] / sum[i][3], sum[i][2] / sum[i][3]] : p));
  }
  return pal.map((p) => p.map(Math.round));
}

function nearestIndex(pal) {
  const cache = new Map();
  return (r, g, b) => {
    const key = (r << 16) | (g << 8) | b;
    let v = cache.get(key);
    if (v !== undefined) return v;
    let best = 1e9;
    v = 0;
    for (let i = 0; i < pal.length; i++) {
      const dr = r - pal[i][0], dg = g - pal[i][1], db = b - pal[i][2];
      const e = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
      if (e < best) { best = e; v = i; }
    }
    cache.set(key, v);
    return v;
  };
}

/** Share of a cell, on each side, left out of its colour vote (cells of 4 px or more). */
const RIM = 0.25;
/** Grid lines along one axis: cell edges from a size and offset (the first cell may be a part-cell). */
function cellEdges(len, s, o) {
  let start = o % s;
  if (start > 0.5) start -= s;
  const out = [];
  for (let p = start; p < len - 0.5; p += s) out.push(Math.max(0, Math.round(p)));
  out.push(len);
  return out.filter((v, i, a) => i === 0 || v > a[i - 1]);
}
/** The image with each cell's rim made transparent: on a blurry source the rim is a blend of neighbours, so a palette
 *  built from the cores keeps the real colours and skips the in-between ones. */
export function cellCores(img, grid) {
  const xs = cellEdges(img.w, grid.sx, grid.ox), ys = cellEdges(img.h, grid.sy, grid.oy), out = makeImage(img.w, img.h);
  for (let ty = 0; ty + 1 < ys.length; ty++) for (let tx = 0; tx + 1 < xs.length; tx++) {
    const cw = xs[tx + 1] - xs[tx], ch = ys[ty + 1] - ys[ty];
    const mx = cw >= 4 ? Math.floor(cw * RIM) : 0, my = ch >= 4 ? Math.floor(ch * RIM) : 0;
    for (let y = ys[ty] + my; y < ys[ty + 1] - my; y++) {
      const i = (y * img.w + xs[tx] + mx) * 4, j = (y * img.w + xs[tx + 1] - mx) * 4;
      out.d.set(img.d.subarray(i, j), i);
    }
  }
  return out;
}

// ---- downscale ---------------------------------------------------------------------------------------------------
/** Downscale without blur: each output pixel takes the most common palette colour of the middle of its source cell
 *  (averaging would invent muddy in-between colours, and a blurry cell's rim is a blend of its neighbours). A cell is
 *  transparent unless `cover` of its middle is opaque.
 *  `grid` is { sx, ox, sy, oy } from detectGrid, or { width } for a fixed output width. */
export function downscale(img, grid, pal, cover = 0.45) {
  const { w, h, d } = img;
  const edges = cellEdges;
  let xs, ys;
  if (grid.width) {
    const s = w / grid.width;
    xs = edges(w, s, 0);
    ys = edges(h, s, 0);
  } else {
    xs = edges(w, grid.sx, grid.ox);
    ys = edges(h, grid.sy, grid.oy);
  }
  const tw = xs.length - 1, th = ys.length - 1;
  const out = makeImage(tw, th), near = nearestIndex(pal), counts = new Uint32Array(pal.length);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    counts.fill(0);
    let opaque = 0, total = 0;
    // vote with the middle of the cell: on blurry sources the rim is a blend with the neighbours
    const cw = xs[tx + 1] - xs[tx], ch = ys[ty + 1] - ys[ty];
    const mx = cw >= 4 ? Math.floor(cw * RIM) : 0, my = ch >= 4 ? Math.floor(ch * RIM) : 0;
    for (let y = ys[ty] + my; y < ys[ty + 1] - my; y++) for (let x = xs[tx] + mx; x < xs[tx + 1] - mx; x++) {
      const i = (y * w + x) * 4; total++;
      if (d[i + 3] < 128) continue;
      opaque++;
      counts[near(d[i], d[i + 1], d[i + 2])]++;
    }
    if (!total || opaque / total < cover) continue;
    let best = 0;
    for (let c = 1; c < counts.length; c++) if (counts[c] > counts[best]) best = c;
    const o = (ty * tw + tx) * 4;
    out.d[o] = pal[best][0]; out.d[o + 1] = pal[best][1]; out.d[o + 2] = pal[best][2]; out.d[o + 3] = 255;
  }
  return out;
}

// ---- tidy-up -----------------------------------------------------------------------------------------------------
/** Lone pixels (no 8-neighbour shares their colour) take the colour 5+ of their 8 neighbours share. Keeps outlines and
 *  one-pixel details that continue a line; removes the salt-and-pepper of busy textures. */
export function despeckle(img) {
  const { w, h } = img, src = img.d, out = makeImage(w, h);
  out.d.set(src);
  const key = (i) => (src[i] << 24 | src[i + 1] << 16 | src[i + 2] << 8 | src[i + 3]) >>> 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4;
    if (src[i + 3] === 0) continue;
    const me = key(i), tally = new Map();
    let same = false;
    for (let dy = -1; dy <= 1 && !same; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const k = key(((y + dy) * w + x + dx) * 4);
      if (k === me) { same = true; break; }
      tally.set(k, (tally.get(k) || 0) + 1);
    }
    if (same) continue;
    let col = 0, n = 0;
    for (const [k, c] of tally) if (c > n) { n = c; col = k; }
    if (n >= 5 && (col & 255) === 255) {
      out.d[i] = col >>> 24; out.d[i + 1] = (col >>> 16) & 255; out.d[i + 2] = (col >>> 8) & 255; out.d[i + 3] = 255;
    }
  }
  return out;
}

/** Clears opaque islands smaller than `share` of the biggest one (crop leftovers beside the sprite). */
export function dropSpecks(img, share = 0.15) {
  const { w, h, d } = img, empty = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) empty[p] = d[p * 4 + 3] === 0 ? 1 : 0;
  const blobs = islands(empty, w, h), big = blobs.reduce((a, b) => Math.max(a, b.length), 0);
  const out = makeImage(w, h);
  out.d.set(d);
  for (const b of blobs) if (b.length < big * share) for (const p of b) out.d.fill(0, p * 4, p * 4 + 4);
  return out;
}

/** Crops to the opaque pixels. */
export function trim(img) {
  const { w, h, d } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return img;
  const out = makeImage(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) out.d.set(d.subarray((y * w + x0) * 4, (y * w + x1 + 1) * 4), (y - y0) * out.w * 4);
  return out;
}

/** One-pixel outline around the sprite (4-neighbour), growing the canvas by 1 px on each side. */
export function outline(img, [r, g, b]) {
  const W = img.w + 2, H = img.h + 2, out = makeImage(W, H);
  for (let y = 0; y < img.h; y++) out.d.set(img.d.subarray(y * img.w * 4, (y + 1) * img.w * 4), ((y + 1) * W + 1) * 4);
  const a = (x, y) => x >= 0 && y >= 0 && x < W && y < H && out.d[(y * W + x) * 4 + 3] > 0;
  const edge = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    if (!a(x, y) && (a(x + 1, y) || a(x - 1, y) || a(x, y + 1) || a(x, y - 1))) edge.push((y * W + x) * 4);
  for (const i of edge) { out.d[i] = r; out.d[i + 1] = g; out.d[i + 2] = b; out.d[i + 3] = 255; }
  return out;
}

/** True when most of the sprite's edge pixels (opaque, touching transparency or the canvas edge) are already dark. */
export function hasOutline(img, share = 0.6) {
  const { w, h, d } = img;
  const a = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  let edge = 0, dark = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!a(x, y) || (a(x + 1, y) && a(x - 1, y) && a(x, y + 1) && a(x, y - 1))) continue;
    const i = (y * w + x) * 4; edge++;
    if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] < 70) dark++;
  }
  return edge >= 8 && dark / edge >= share;
}

/** The colours actually used, most common first. */
export function usedColours(img) {
  const t = new Map();
  for (let i = 0; i < img.d.length; i += 4) {
    if (!img.d[i + 3]) continue;
    const k = (img.d[i] << 16) | (img.d[i + 1] << 8) | img.d[i + 2];
    t.set(k, (t.get(k) || 0) + 1);
  }
  return [...t.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => [k >> 16, (k >> 8) & 255, k & 255]);
}

export const hex = ([r, g, b]) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");

// ---- the whole pipeline ------------------------------------------------------------------------------------------
export const PRESETS = {
  "ai-sprite": { label: "AI art → game sprite", removeBg: true, size: "auto", width: 48, colours: 24, cover: 0.45, despeckle: true, specks: true, trim: true, outline: true },
  "upscaled": { label: "Upscaled pixel art → 1×", removeBg: false, size: "auto", width: 64, colours: 64, cover: 0.5, despeckle: false, specks: false, trim: false, outline: false },
  "painting": { label: "Painting → pixel art", removeBg: false, size: "width", width: 96, colours: 16, cover: 0.5, despeckle: true, specks: false, trim: false, outline: false },
  "icon": { label: "Item icon (16×16)", removeBg: true, size: "width", width: 14, colours: 12, cover: 0.45, despeckle: true, specks: true, trim: true, outline: true },
};

/** Runs every step in order. Options as in PRESETS plus step/far (background: far is the tolerance), outlineColour [r,g,b].
 *  Returns { out, grid, palette, notes } where grid is the cell size used (or null for a fixed width). */
export function clean(img, o) {
  const notes = [];
  let src = img;
  if (o.removeBg) src = cutOut(img, { step: o.step ?? 34, far: o.far ?? 120 });
  let grid = null, target;
  if (o.size === "auto") {
    let g = detectGrid(src);
    if (!gridOk(g) && src !== img) { const g2 = detectGrid(img); if (gridOk(g2)) g = g2; }
    if (gridOk(g)) {
      grid = g; target = g;
      notes.push(g.conf >= GRID_MIN ? `Found a ${g.sx}×${g.sy} px grid (match ${Math.round(g.conf * 100)}%).`
        : `Found a soft ${g.sx}×${g.sy} px grid (the source is blurry): check the grid lines over the original.`);
    } else {
      target = { width: o.width };
      notes.push(`No clear pixel grid, so it was scaled to ${o.width} px wide instead. If the result looks smeared, measure one`
        + ` "pixel" in the original and set Output size > Each cell is N source px; the grid lines show the fit.`);
    }
  } else if (o.size === "cell") {
    grid = { sx: o.cell, ox: o.ox || 0, sy: o.cell, oy: o.oy || 0 }; target = grid;
  } else {
    target = { width: o.width };
  }
  // With a grid, the background comes off after the cells are clean (see cutCells): a blurred edge can't lead the cut
  // into a dark outline. The pixel-level cut is the fallback, and stays for sources that come already cut out.
  let solid = true;
  for (let i = 3; i < img.d.length && solid; i += 4) if (img.d[i] < 128) solid = false;
  const cells = !!(o.removeBg && grid && solid);
  const base = cells ? img : src;
  const palette = medianCut(grid ? cellCores(base, grid) : base, o.colours + (cells ? 1 : 0));
  let out = downscale(base, target, palette, o.cover);
  if (cells) {
    out = cutCells(out, { near: o.near ?? Math.round((o.far ?? 120) / 3) });
    // the background had a palette slot of its own; if it shared one with the sprite, trim back to the colours asked for
    if (usedColours(out).length > o.colours) { const p = medianCut(out, o.colours); out = downscale(out, { sx: 1, ox: 0, sy: 1, oy: 0 }, p, 0.5); }
  }
  if (o.despeckle) out = despeckle(out);
  if (o.specks) out = dropSpecks(out, 0.15);
  if (o.trim) out = trim(out);
  if (o.outline && hasOutline(out)) notes.push("It already has a dark outline, so no second one was added.");
  else if (o.outline) out = outline(out, o.outlineColour || [26, 20, 32]);
  return { out, grid, palette: usedColours(out), notes };
}
