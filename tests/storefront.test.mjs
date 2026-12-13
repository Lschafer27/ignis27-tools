import { test } from "node:test";
import assert from "node:assert/strict";
import { groupPaths, packTitle, prettyName, isImagePath, contentBox, detectFrames, showBox, gridGuess, spread, fitScale,
  gridLayout, coverLayout, contactPages, subtitle, listingText, COVER, COVER_SIZES, isGenericName, gifLayout, sizeVariants } from "../storefront/core.js";
import { demoPack } from "../storefront/demo.js";

const blank = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const dot = (img, x, y, w = 1, h = 1) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) img.data[(j * img.width + i) * 4 + 3] = 255; };
const inside = (p, r) => p.x >= r.x && p.y >= r.y && p.x + p.w <= r.x + r.w && p.y + p.h <= r.y + r.h;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("names and groups", () => {
  assert.equal(prettyName("Pack/walk_cycles-v2.png"), "Walk cycles v2");
  const paths = ["Pack/Sprites/Items/a.png", "Pack/Sprites/Items/b.png", "Pack/Sprites/Characters/c.png", "Pack/Sprites/logo.png"];
  const g = groupPaths(paths);
  assert.deepEqual(g.map((x) => x.label), ["Characters", "Items", "Sprites"]);
  assert.deepEqual(g[1].items, [0, 1]);
  assert.equal(packTitle(["Ancient_Greece_Myths/x/y.png"]), "Ancient Greece Myths");
  assert.ok(isImagePath("a/b.PNG"));
  assert.ok(!isImagePath("__MACOSX/a/._b.png"));
  assert.ok(!isImagePath("a/readme.txt"));
});

test("content box and first frame of a sheet", () => {
  const img = blank(72, 32);   // 3 frames of 24x32, gutters between
  dot(img, 6, 4, 12, 26); dot(img, 30, 5, 12, 25); dot(img, 54, 4, 12, 26);
  assert.deepEqual(contentBox(img, { x: 0, y: 0, w: 24, h: 32 }), { x: 6, y: 4, w: 12, h: 26 });
  const f = detectFrames(img);
  assert.deepEqual([f.fw, f.fh, f.frames], [24, 32, 3]);
  const b = showBox(img, f.fw, f.fh);
  assert.deepEqual([b.x, b.y, b.w, b.h, b.frames], [6, 4, 12, 26, 3]);
});

test("a single sprite is not mistaken for a sheet", () => {
  const img = blank(32, 32); dot(img, 4, 4, 24, 24);
  assert.equal(detectFrames(img).frames, 1);
  const two = blank(40, 16); dot(two, 2, 2, 10, 10); dot(two, 22, 3, 14, 10);   // uneven: not a grid
  assert.equal(detectFrames(two).frames, 1);
});

test("the demo walkers are read as sheets", () => {
  const walk = demoPack().find((p) => p.path.includes("Characters"));
  const f = detectFrames(walk.img);
  assert.ok(f.frames > 1, `frames ${f.frames}`);
  assert.ok(showBox(walk.img, f.fw, f.fh).h <= 32);
});

test("grid guess", () => {
  assert.equal(gridGuess([{ w: 16, h: 16 }, { w: 32, h: 16 }, { w: 16, h: 32 }, { w: 48, h: 48 }]), 16);
  assert.equal(gridGuess([{ w: 24, h: 32 }, { w: 24, h: 32 }, { w: 48, h: 64 }]), 8);
  assert.equal(gridGuess([{ w: 900, h: 600 }, { w: 1200, h: 800 }]), 0);
});

test("spread and scale", () => {
  assert.deepEqual(spread([1, 2, 3, 4, 5, 6, 7, 8], 4), [1, 3, 5, 7]);
  assert.deepEqual(spread([1, 2], 4), [1, 2]);
  assert.equal(fitScale(16, 16, 100, 100), 6);
  assert.equal(fitScale(16, 16, 100, 100, 4), 4);
  assert.ok(fitScale(800, 400, 200, 200) < 1);
});

test("preview grid: cells in bounds, no overlaps, crisp whole-number scales for pixel art", () => {
  const items = Array.from({ length: 40 }, (_, i) => ({ w: 12 + (i % 5), h: 16 }));
  const L = gridLayout(items, { width: 1280 });
  assert.equal(L.places.length, 40);
  for (const p of L.places) {
    assert.ok(Number.isInteger(p.scale) && p.scale >= 1);
    assert.ok(inside(p, p.cell));
    assert.ok(p.cell.x >= 0 && p.cell.x + p.cell.w <= 1280);
  }
  for (let i = 1; i < L.places.length; i++) assert.ok(!overlap(L.places[i - 1].cell, L.places[i].cell));
  assert.ok(L.height > L.top);
  const pics = gridLayout([{ w: 1600, h: 900 }, { w: 1200, h: 800 }], { width: 1280 });
  for (const p of pics.places) assert.ok(p.scale < 1 && p.w <= 1280);
});

test("grid respects a height cap", () => {
  const items = Array.from({ length: 500 }, () => ({ w: 16, h: 16 }));
  const L = gridLayout(items, { width: 960, maxH: 1200 });
  assert.ok(L.height <= 1200, `height ${L.height}`);
  assert.ok(L.shown < 500);
  const pages = contactPages(items, { width: 960, maxH: 1200 });
  assert.equal(pages.reduce((s, p) => s + p.shown, 0), 500);
  assert.deepEqual(pages.flatMap((p) => p.places.map((q) => q.i)), items.map((_, i) => i));
});

test("cover: rows above the band, inside the cover, not overlapping", () => {
  const rows = [Array.from({ length: 9 }, () => ({ w: 64, h: 64 })), Array.from({ length: 30 }, () => ({ w: 12, h: 26 })),
    Array.from({ length: 12 }, () => ({ w: 16, h: 16 }))];
  const C = coverLayout(rows, { band: 120 });
  for (const p of C.places) assert.ok(inside(p, { x: 0, y: 0, w: COVER.w, h: COVER.h - 120 }), JSON.stringify(p));
  for (let a = 0; a < C.places.length; a++) for (let b = a + 1; b < C.places.length; b++) assert.ok(!overlap(C.places[a], C.places[b]));
  for (const r of [0, 1, 2]) assert.ok(C.places.filter((p) => p.row === r).length >= 5, `row ${r}`);
  assert.ok(C.places.filter((p) => p.row === 2).every((p) => p.scale >= 2), "small items are enlarged");
  assert.deepEqual(C.band, { x: 0, y: 380, w: 630, h: 120 });
});

test("words", () => {
  assert.equal(subtitle({ total: 412, grid: 16 }), "Game Asset Pack  |  412 sprites  |  16 px grid");
  assert.equal(subtitle({ total: 1, grid: 0, kind: "Free Pack" }), "Free Pack  |  1 sprite");
  const t = listingText({ title: "Pack", grid: 16, groups: [{ label: "Items", count: 2, sizes: ["16x16"], animated: 0 }], files: ["Items/a.png"] });
  assert.match(t, /2 images in 1 group, drawn on a 16 px grid/);
  assert.match(t, /- Items: 2 {2}\[16x16\]/);
  assert.match(t, /Items\/a\.png/);
});

test("rows that touch are found inside the first column; square strips need clear sides", () => {
  const split = blank(72, 64);
  for (let c = 0; c < 3; c++) { dot(split, c * 24 + 4, 2, 14, 29); dot(split, c * 24 + 4, 33, 14, 29); }
  dot(split, 30, 30, 4, 4);   // column 2's rows touch, so the sheet as a whole has no row gutters
  assert.deepEqual([detectFrames(split).fw, detectFrames(split).fh], [24, 32]);
  const strip = blank(192, 48);
  for (let k = 0; k < 4; k++) dot(strip, k * 48 + 4, 6, 40, 36);
  dot(strip, 50, 20, 1, 2);   // a loose pixel (a spark) inside frame 2: the gutters are ragged
  assert.deepEqual([detectFrames(strip).fw, detectFrames(strip).fh], [48, 48]);
  const banner = blank(192, 48); dot(banner, 0, 10, 192, 20);   // one long sprite touching both ends
  assert.equal(detectFrames(banner).frames, 1);
});

// ---- audit 2026-12-12 ----
test("generic export folders don't become the pack title", () => {
  for (const g of ["32px", "png", "Sprites", "export", "64x64", "2x", "New folder"]) assert.equal(isGenericName(g), true, g);
  for (const n of ["Craterhold", "Forest Tiles", "Ancient_Greece"]) assert.equal(isGenericName(n), false, n);
  assert.equal(packTitle(["32px/ground/a.png"], ""), "");
  assert.equal(packTitle(["Forest_Tiles/ground/a.png"], ""), "Forest Tiles");
});

test("cover sizes and the animated preview layout", () => {
  assert.deepEqual([COVER_SIZES.itch.w, COVER_SIZES.itch.h], [630, 500]);
  const L = gifLayout([{ w: 32, h: 32 }, { w: 32, h: 32 }, { w: 48, h: 48 }], { width: 630 });
  assert.equal(L.places.length, 3);
  assert.ok(L.places.every((p) => p.k === L.places[0].k && Number.isInteger(p.k) && p.x >= 0 && p.x + p.w <= 630));
  assert.ok(L.height <= 630);
});

test("a packed sheet with uneven rows is split when its frames share a shape; different shapes stay whole", () => {
  // 4 x 3 cells of 48: rows hold 4, 1 and 3 frames; the last row lies down, wider than the gutters elsewhere
  const sheet = (odd) => {
    const img = blank(192, 144);
    for (const [r, n] of [[0, 4], [1, 1], [2, 3]]) for (let c = 0; c < n; c++) {
      if (odd && r === 0 && c === 1) { dot(img, 54, 30, 36, 8); continue; }    // a flat bar
      if (odd && r === 0 && c === 2) { dot(img, 116, 4, 8, 40); continue; }    // a tall pole
      if (r < 2) { dot(img, c * 48 + 14 + (c % 2), r * 48 + 10, 20, 30); dot(img, c * 48 + 10, r * 48 + 14, 4, 6); }
      else { dot(img, c * 48 + 14, r * 48 + 12, 20, 28); dot(img, c * 48 + 2, r * 48 + 34, 44, 6); }
    }
    return img;
  };
  const f = detectFrames(sheet(false));
  assert.deepEqual([f.fw, f.fh], [48, 48]);
  assert.equal(showBox(sheet(false), f.fw, f.fh).cellW, 48);
  assert.equal(detectFrames(sheet(true)).frames, 1);
});

test("a tall cover row takes several even lines of sprites, inside the cover, not overlapping", () => {
  const rows = [Array.from({ length: 6 }, () => ({ w: 64, h: 48 })), Array.from({ length: 40 }, () => ({ w: 64, h: 64 }))];
  const C = coverLayout(rows, { w: 1080, h: 1080, band: 160 });
  for (const p of C.places) assert.ok(inside(p, { x: 0, y: 0, w: 1080, h: 1080 - 160 }), JSON.stringify(p));
  for (let a = 0; a < C.places.length; a++) for (let b = a + 1; b < C.places.length; b++) assert.ok(!overlap(C.places[a], C.places[b]));
  const lines = (r) => [...new Set(C.places.filter((p) => p.row === r).map((p) => p.y))].length;
  assert.ok(lines(1) >= 2, "the big group fills its height");
  const ys = C.places.filter((p) => p.row === 0).map((p) => p.y), counts = [...new Set(ys)].map((y) => ys.filter((v) => v === y).length);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `lines are even: ${counts}`);
});

test("a pack in several sizes keeps one copy of each sprite, and shelves are named for what's inside", () => {
  const paths = [];
  for (const size of ["32px", "64px", "96px"]) {
    for (const f of ["ground/dust/a.png", "ground/dust/b.png", "props/cargo/c.png", "walls/fence/d.png"]) paths.push(`Pack/png/${size}/${f}`);
    paths.push(size === "32px" ? "Pack/sheets/e.png" : `Pack/sheets/${size}/e.png`);
  }
  const v = sizeVariants(paths);
  assert.deepEqual(v.sizes, ["32px", "64px", "96px"]);
  assert.equal(v.chosen, "32px");
  assert.equal(v.keep.length, 5);
  const kept = v.keep.map((i) => paths[i]);
  assert.ok(kept.every((p) => !/64px|96px/.test(p)), kept.join());
  assert.ok(kept.includes("Pack/sheets/e.png"), "a sheet with no size folder counts as the smallest");
  assert.deepEqual(groupPaths(kept).map((g) => g.label), ["Ground", "Props", "Sheets", "Walls"]);
  // a pack whose sizes hold different sprites is left alone
  const odd = ["P/32px/a.png", "P/32px/b.png", "P/64px/c.png", "P/64px/d.png"];
  assert.equal(sizeVariants(odd).keep.length, 4);
  assert.equal(sizeVariants(["P/a.png", "P/b.png"]).dropped, 0);
  assert.match(listingText({ title: "P", groups: [{ label: "A", count: 1, sizes: [] }], sizes: ["1x", "2x"] }), /Each one comes in 2 sizes: 1x, 2x\./);
});
