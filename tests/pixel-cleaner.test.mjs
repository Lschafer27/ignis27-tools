import { test } from "node:test";
import assert from "node:assert/strict";
import { GRID_MIN, gridOk, hasOutline, makeImage, detectGrid, medianCut, downscale, cutOut, despeckle, outline, trim, clean } from "../pixel-cleaner/core.js";

// a small deterministic "sprite": 12x9 cells of 5 colours
const PAL = [[20, 24, 40], [200, 60, 50], [240, 200, 90], [60, 150, 90], [90, 110, 220]];
function sprite(cw = 12, ch = 9) {
  const cells = [];
  let s = 7;
  for (let i = 0; i < cw * ch; i++) { s = (s * 1103515245 + 12345) >>> 0; cells.push((s >>> 16) % PAL.length); }
  return cells;
}
/** Blows cells up to `cell` px with an offset and a little noise, like AI "pixel art". */
function upscale(cells, cw, ch, cell, off = 3, noise = 12) {
  const w = Math.round(cw * cell + off), h = Math.round(ch * cell + off), img = makeImage(w, h);
  let s = 99;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = Math.min(cw - 1, Math.max(0, Math.floor((x - off) / cell)));
    const cy = Math.min(ch - 1, Math.max(0, Math.floor((y - off) / cell)));
    const c = PAL[cells[cy * cw + cx]], i = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) { s = (s * 1103515245 + 12345) >>> 0; img.d[i + k] = c[k] + ((s >>> 16) % (2 * noise + 1)) - noise; }
    img.d[i + 3] = 255;
  }
  return img;
}

test("detectGrid finds an 8 px grid under noise", () => {
  const img = upscale(sprite(), 12, 9, 8);
  const g = detectGrid(img);
  assert.ok(Math.abs(g.sx - 8) < 0.11, `sx ${g.sx}`);
  assert.ok(Math.abs(g.sy - 8) < 0.11, `sy ${g.sy}`);
  assert.ok(g.conf >= GRID_MIN, `conf ${g.conf}`);
});

test("detectGrid copes with a fractional cell size", () => {
  const img = upscale(sprite(20, 14), 20, 14, 6.5, 0);
  const g = detectGrid(img);
  assert.ok(Math.abs(g.sx - 6.5) < 0.11, `sx ${g.sx}`);
});

test("grid + palette downscale recovers the original cells", () => {
  const cells = sprite(), img = upscale(cells, 12, 9, 8);
  const g = detectGrid(img), pal = medianCut(img, 5), out = downscale(img, g, pal);
  // the 3 px offset makes a part-cell at the left/top: find the 12x9 block that matches
  let best = 0;
  for (let oy = 0; oy <= out.h - 9; oy++) for (let ox = 0; ox <= out.w - 12; ox++) {
    let ok = 0;
    for (let y = 0; y < 9; y++) for (let x = 0; x < 12; x++) {
      const i = ((y + oy) * out.w + x + ox) * 4, c = PAL[cells[y * 12 + x]];
      if (Math.abs(out.d[i] - c[0]) + Math.abs(out.d[i + 1] - c[1]) + Math.abs(out.d[i + 2] - c[2]) < 30) ok++;
    }
    best = Math.max(best, ok);
  }
  assert.ok(best >= 12 * 9 * 0.97, `${best} of 108 cells match`);
});

test("plain noise has no confident grid", () => {
  const img = makeImage(200, 200);
  let s = 1;
  for (let i = 0; i < img.d.length; i++) { s = (s * 1103515245 + 12345) >>> 0; img.d[i] = (i & 3) === 3 ? 255 : (s >>> 16) & 255; }
  assert.ok(detectGrid(img).conf < GRID_MIN);
});

test("cutOut removes a flat background and keeps the shape", () => {
  const img = makeImage(40, 40);
  for (let p = 0; p < 1600; p++) {
    const x = p % 40, y = (p / 40) | 0, inside = x >= 10 && x < 30 && y >= 12 && y < 28, i = p * 4;
    const c = inside ? [200, 50, 60] : [255, 0, 255];
    img.d.set([...c, 255], i);
  }
  const out = cutOut(img);
  assert.equal(out.d[3], 0);
  assert.equal(out.d[(20 * 40 + 20) * 4 + 3], 255);
  const t = trim(out);
  assert.deepEqual([t.w, t.h], [20, 16]);
});

test("despeckle fixes a lone pixel but keeps a line", () => {
  const img = makeImage(5, 5);
  for (let p = 0; p < 25; p++) img.d.set([10, 10, 10, 255], p * 4);
  img.d.set([250, 0, 0, 255], (2 * 5 + 2) * 4);
  assert.equal(despeckle(img).d[(2 * 5 + 2) * 4], 10);
  for (let x = 0; x < 5; x++) img.d.set([250, 0, 0, 255], (2 * 5 + x) * 4);
  assert.equal(despeckle(img).d[(2 * 5 + 2) * 4], 250);
});

test("outline adds a 1 px border", () => {
  const img = makeImage(2, 2);
  for (let p = 0; p < 4; p++) img.d.set([100, 100, 100, 255], p * 4);
  const o = outline(img, [1, 2, 3]);
  assert.deepEqual([o.w, o.h], [4, 4]);
  assert.deepEqual([...o.d.subarray(4, 8)], [1, 2, 3, 255]);
  assert.equal(o.d[3], 0);   // corners stay clear (4-neighbour)
});

test("clean runs the whole AI-sprite preset", () => {
  const img = upscale(sprite(), 12, 9, 8);
  const r = clean(img, { removeBg: false, size: "auto", width: 48, colours: 8, cover: 0.45, despeckle: true, specks: true, trim: true, outline: true });
  assert.ok(r.grid);
  assert.ok(r.out.w >= 14 && r.out.w <= 16, `w ${r.out.w}`);
  assert.ok(r.palette.length <= 9);
});

/** A 3-tap box blur, like a soft upscale or a JPEG. */
function blur(img, passes = 2) {
  const { w, h } = img;
  for (let p = 0; p < passes; p++) {
    const src = img.d.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
      let sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h) { sum += src[(Y * w + X) * 4 + k]; n++; }
      }
      img.d[(y * w + x) * 4 + k] = sum / n;
    }
  }
  return img;
}

test("a blurred upscale still gives a usable grid", () => {
  const g = detectGrid(blur(upscale(sprite(24, 20), 24, 20, 7.6, 2, 20), 3));
  assert.ok(gridOk(g), JSON.stringify(g));
  assert.ok(Math.abs(g.sx - 7.6) < 0.2 && Math.abs(g.sy - 7.6) < 0.2, JSON.stringify(g));
});

test("a grid that is far from square is not used", () => {
  assert.equal(gridOk({ sx: 13, sy: 2.9, conf: 0.9 }), false);
  assert.equal(gridOk({ sx: 8, sy: 8, conf: 0.2, agreed: true }), true);
});

test("cell mode takes a shift, and the no-grid note says what to do", () => {
  const img = upscale(sprite(), 12, 9, 8, 3);
  const r = clean(img, { removeBg: false, size: "cell", cell: 8, ox: 3, oy: 3, colours: 5, cover: 0.5 });
  assert.equal(r.out.w, 13); assert.equal(r.grid.ox, 3);
  const n = new Uint8ClampedArray(64 * 64 * 4); let s = 3;
  for (let i = 0; i < n.length; i++) { s = (s * 1103515245 + 12345) >>> 0; n[i] = i % 4 === 3 ? 255 : s >>> 24; }
  const noisy = clean({ w: 64, h: 64, d: n }, { removeBg: false, size: "auto", width: 16, colours: 8, cover: 0.5 });
  assert.match(noisy.notes.join(" "), /Each cell is N source px/);
});

test("an outline is not added twice", () => {
  const img = makeImage(10, 10);
  for (let y = 1; y < 9; y++) for (let x = 1; x < 9; x++) {
    const i = (y * 10 + x) * 4, rim = x === 1 || y === 1 || x === 8 || y === 8;
    img.d.set(rim ? [20, 16, 28, 255] : [220, 90, 60, 255], i);
  }
  assert.ok(hasOutline(img));
  const r = clean(img, { removeBg: false, size: "cell", cell: 1, colours: 4, cover: 0.5, outline: true });
  assert.equal(r.out.w, 10);
  assert.match(r.notes.join(" "), /already has a dark outline/);
});

/** An outlined figure (12x18 cells: dark outline, coloured fill) on a flat background, upscaled, blurred and noisy. */
function figureOn(bgCol, cell = 7.6) {
  const cw = 12, ch = 18, m = 3, W = cw + 2 * m, H = ch + 2 * m, cells = [];
  const inside = (x, y) => ((x - 5.5) / 6) ** 2 + ((y - 8.5) / 9) ** 2 <= 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = x - m, Y = y - m;
    if (!inside(X, Y)) { cells.push(bgCol); continue; }
    const rim = !inside(X - 1, Y) || !inside(X + 1, Y) || !inside(X, Y - 1) || !inside(X, Y + 1);
    cells.push(rim ? [20, 16, 28] : Y < 6 ? [240, 200, 160] : (X + Y) % 3 ? [70, 120, 210] : [200, 70, 60]);
  }
  const w = Math.round(W * cell), h = Math.round(H * cell), img = makeImage(w, h);
  let s = 5;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = cells[Math.min(H - 1, Math.floor(y / cell)) * W + Math.min(W - 1, Math.floor(x / cell))], i = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) { s = (s * 1103515245 + 12345) >>> 0; img.d[i + k] = c[k] + ((s >>> 16) % 13) - 6; }
    img.d[i + 3] = 255;
  }
  return blur(img, 2);
}
const AI = { removeBg: true, size: "auto", width: 48, colours: 16, cover: 0.45, despeckle: false, specks: true, trim: true, outline: false };

test("a dark outline on a dark background survives the background removal", () => {
  const r = clean(figureOn([34, 42, 62]), AI);
  assert.equal(r.grid && Math.round(r.grid.sx * 10) / 10, 7.6);
  assert.deepEqual([r.out.w, r.out.h], [12, 18]);
  // every pixel that touches transparency (or the edge) is outline-dark
  const { w, h, d } = r.out, a = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a(x, y) && !(a(x - 1, y) && a(x + 1, y) && a(x, y - 1) && a(x, y + 1)))
    assert.ok(d[(y * w + x) * 4] < 60, `light edge pixel at ${x},${y}`);
});

test("a light background leaves no pale halo around the outline", () => {
  const r = clean(figureOn([250, 250, 248]), AI);
  assert.deepEqual([r.out.w, r.out.h], [12, 18]);
  const { w, h, d } = r.out, a = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a(x, y) && !(a(x - 1, y) && a(x + 1, y) && a(x, y - 1) && a(x, y + 1)))
    assert.ok(d[(y * w + x) * 4] < 60, `pale edge pixel at ${x},${y}`);
});

test("a small sprite's own outline is not taken for the grid", () => {
  // 12 cells across at 8 px: the figure's edges are ~90 px apart on both axes, which must not beat the 8 px grid
  const g = detectGrid(cutOut(figureOn([250, 250, 248], 8)));
  assert.ok(gridOk(g), JSON.stringify(g));
  assert.equal(g.sx, 8);
});
