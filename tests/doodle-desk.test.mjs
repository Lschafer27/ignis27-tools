import { test } from "node:test";
import assert from "node:assert/strict";
import {
  hexToRgb, rgbToHex, PANS, TOOLS, widthAt, alphaAt, smooth, stamps, mirror, bounds, clampRect, unionRect,
  recognise, shapePoints, floodFill, newLog, commit, undo, redo, timelapseFrames,
  SHAPES, dragBox, shapePaths, thin, pointInPoly, polyArea, placePoint, placedBounds,
} from "../doodle-desk/core.js";

const wobble = (pts, amt, seed = 1) => { let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * amt; return pts.map(([x, y]) => [x + r(), y + r(), 0.6]); };
const circle = (cx, cy, rx, ry, n = 60) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos((i / n) * 6.283) * rx, cy + Math.sin((i / n) * 6.283) * ry]);
const rect = (x, y, w, h, per = 15) => { const c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], out = []; for (let k = 0; k < 4; k++) for (let i = 0; i < per; i++) out.push([c[k][0] + ((c[k + 1][0] - c[k][0]) * i) / per, c[k][1] + ((c[k + 1][1] - c[k][1]) * i) / per]); out.push([x, y]); return out; };
const line = (x0, y0, x1, y1, n = 30) => Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);

test("colours round-trip and the tin has 16 named pans", () => {
  assert.deepEqual(hexToRgb("#e24a33"), [226, 74, 51]);
  assert.deepEqual(hexToRgb("#abc"), [170, 187, 204]);
  assert.equal(rgbToHex([226, 74, 51]), "#e24a33");
  assert.equal(PANS.length, 16);
  for (const [name, hex] of PANS) { assert.ok(name); assert.equal(rgbToHex(hexToRgb(hex)), hex); }
});

test("pressure widens ink and darkens pencil; markers stay flat", () => {
  assert.ok(widthAt("ink", 10, 1) > widthAt("ink", 10, 0.2) * 2.5);
  assert.equal(widthAt("marker", 16, 0.1), widthAt("marker", 16, 1));
  assert.ok(alphaAt("pencil", 0.9, 1) > alphaAt("pencil", 0.9, 0.1) * 2);
  for (const t of Object.keys(TOOLS)) assert.ok(widthAt(t, 10, 0) > 0);
});

test("smoothing keeps the ends and calms the wobble", () => {
  const raw = wobble(line(0, 0, 200, 0, 80), 6);
  const sm = smooth(raw, 0.6);
  assert.deepEqual(sm.at(-1), raw.at(-1));
  const jitter = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.abs(p[1] - pts[i][1]), 0);
  assert.ok(jitter(sm) < jitter(raw) * 0.7);
});

test("stamps are evenly spaced along the path", () => {
  const s = stamps([[0, 0, 0.2], [100, 0, 1]], 10);
  assert.equal(s.length, 11);
  for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i][0] - s[i - 1][0] - 10) < 1e-9);
  assert.ok(Math.abs(s[5][2] - 0.6) < 1e-9);
  // Spacing carries across corners rather than restarting.
  const c = stamps([[0, 0, 1], [15, 0, 1], [15, 15, 1]], 10);
  assert.equal(c.length, 4);
});

test("QuickShape: wobbly lines, circles, ellipses and boxes snap; squiggles don't", () => {
  assert.equal(recognise(wobble(line(10, 10, 300, 120), 3))?.kind, "line");
  const e = recognise(wobble(circle(200, 200, 80, 80), 3));
  assert.equal(e?.kind, "ellipse"); assert.ok(Math.abs(e.rx - 80) < 6 && Math.abs(e.cx - 200) < 6);
  assert.equal(recognise(wobble(circle(200, 200, 120, 50), 2))?.kind, "ellipse");
  assert.equal(recognise(wobble(rect(50, 50, 200, 120), 2))?.kind, "rect");
  const zig = Array.from({ length: 40 }, (_, i) => [i * 8, i % 2 ? 0 : 60]);
  assert.equal(recognise(zig.map(([x, y]) => [x, y, 0.5])), null);
  const hook = [...line(0, 0, 100, 0, 20), ...line(100, 0, 100, 100, 20)];
  assert.equal(recognise(hook.map(([x, y]) => [x, y, 0.5])), null);
  assert.equal(recognise([[0, 0, 1], [3, 3, 1], [5, 5, 1], [6, 6, 1]]), null);   // too small to mean anything
});

test("shapes turn back into points with the same brush", () => {
  const pts = shapePoints({ kind: "rect", x: 0, y: 0, w: 30, h: 20 }, 0.7, 5);
  const b = bounds(pts);
  assert.deepEqual([b.x, b.y, b.w, b.h], [0, 0, 30, 20]);
  assert.ok(pts.every((p) => p[2] === 0.7));
  const ring = shapePoints({ kind: "ellipse", cx: 50, cy: 50, rx: 20, ry: 10 });
  assert.ok(ring.every(([x, y]) => Math.abs(Math.hypot((x - 50) / 20, (y - 50) / 10) - 1) < 1e-9));
});

test("flood fill stays inside lines, tucks one pixel under them, and stops at the page edge", () => {
  const W = 20, H = 12, img = () => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4) });
  const sample = img(), target = img();
  // A box outline from (4,2) to (14,9) in black on the sample.
  for (let x = 4; x <= 14; x++) for (const y of [2, 9]) sample.data.set([0, 0, 0, 255], (y * W + x) * 4);
  for (let y = 2; y <= 9; y++) for (const x of [4, 14]) sample.data.set([0, 0, 0, 255], (y * W + x) * 4);
  const r = floodFill(sample, target, 8, 5, [255, 0, 0]);
  const red = (x, y) => target.data[(y * W + x) * 4] === 255;
  assert.ok(red(8, 5) && red(5, 3) && red(13, 8));
  assert.ok(red(4, 5), "tucks under the line");
  assert.ok(!red(3, 5) && !red(8, 1) && !red(0, 0), "never escapes");
  assert.deepEqual(r, { x: 4, y: 2, w: 11, h: 8 });
  // Outside the box: fills the rest of the page.
  const t2 = img();
  floodFill(sample, t2, 0, 0, [0, 0, 255]);
  assert.equal(t2.data[2], 255);
  assert.equal(t2.data[(5 * W + 8) * 4 + 2], 0);
  assert.equal(floodFill(sample, t2, -1, 3, [0, 0, 0]), null);
});

test("symmetry, rects and the log", () => {
  assert.deepEqual(mirror([[10, 5, 0.5]], 50), [[90, 5, 0.5]]);
  assert.deepEqual(clampRect({ x: -5.5, y: 3.2, w: 20, h: 100 }, 10, 50), { x: 0, y: 3, w: 10, h: 47 });
  assert.equal(clampRect({ x: 20, y: 0, w: 5, h: 5 }, 10, 10), null);
  assert.deepEqual(unionRect({ x: 0, y: 0, w: 5, h: 5 }, { x: 3, y: 4, w: 5, h: 5 }), { x: 0, y: 0, w: 8, h: 9 });
  const log = newLog();
  commit(log, { id: 1 }); commit(log, { id: 2 });
  assert.equal(undo(log).id, 2); assert.equal(redo(log).id, 2); assert.equal(undo(log).id, 2);
  commit(log, { id: 3 });
  assert.equal(redo(log), null, "a new action clears redo");
  assert.deepEqual(log.done.map((a) => a.id), [1, 3]);
  const capped = newLog();
  for (let i = 0; i < 10; i++) commit(capped, { id: i }, 4);
  assert.equal(capped.done.length, 4); assert.equal(capped.dropped, 6);
});

test("timelapse frames end on actions in order and cover every action", () => {
  const acts = [{ points: new Array(200) }, { fill: 1 }, { points: new Array(20) }, { points: new Array(400) }];
  const f = timelapseFrames(acts, 12);
  assert.equal(f.at(-1).upTo, 3);
  for (let i = 1; i < f.length; i++) { assert.ok(f[i].frame > f[i - 1].frame); assert.ok(f[i].upTo > f[i - 1].upTo); }
  assert.deepEqual(timelapseFrames([], 12), []);
});

test("dragBox keeps boxes square, snaps lines to 15°, and grows from the centre", () => {
  assert.deepEqual(dragBox([10, 10], [50, 30], { square: true }), { a: [10, 10], b: [50, 50] });
  assert.deepEqual(dragBox([10, 10], [-30, 20], { square: true }), { a: [10, 10], b: [-30, 50] });
  const l = dragBox([0, 0], [100, 4], { square: true, kind: "line" });
  assert.ok(Math.abs(l.b[1]) < 1e-9 && Math.abs(l.b[0] - Math.hypot(100, 4)) < 1e-9);
  assert.deepEqual(dragBox([100, 100], [120, 130], { centre: true }), { a: [80, 70], b: [120, 130] });
});

test("every stencil shape stays inside its box (arrows and lines run end to end)", () => {
  for (const kind of Object.keys(SHAPES)) {
    const paths = shapePaths(kind, [40, 300], [240, 100], { sides: 6, width: 6 });
    assert.ok(paths.length, kind);
    for (const p of paths) for (const [x, y] of p.pts) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y), kind);
      if (kind !== "arrow") assert.ok(x >= 40 - 1e-6 && x <= 240 + 1e-6 && y >= 100 - 1e-6 && y <= 300 + 1e-6, `${kind} ${x},${y}`);
    }
  }
  assert.equal(shapePaths("star", [0, 0], [100, 100], { sides: 5 })[0].pts.length, 10);
  assert.equal(shapePaths("polygon", [0, 0], [100, 100], { sides: 8 })[0].pts.length, 8);
  const [shaft, head] = shapePaths("arrow", [0, 0], [200, 0], { width: 4 });
  assert.equal(head.solid, true);
  assert.deepEqual(head.pts[0], [200, 0]);
  assert.ok(shaft.pts[1][0] < 200);
  const heart = shapePaths("heart", [0, 0], [290, 290])[0].pts, ys = heart.map((p) => p[1]);
  assert.ok(Math.min(...ys) >= -1e-6 && Math.max(...ys) <= 290 + 1e-6 && Math.max(...ys) > 280, "the heart's tip reaches the bottom");
});

test("scissors: thin, inside tests, area, and where a moved piece lands", () => {
  assert.equal(thin([[0, 0], [1, 0], [2, 0], [5, 0], [5, 1], [9, 0]], 3).length, 3);
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.ok(pointInPoly(5, 5, sq) && !pointInPoly(15, 5, sq));
  assert.equal(polyArea(sq), 100);
  const r = { x: 0, y: 0, w: 10, h: 10 };
  assert.deepEqual(placePoint([10, 5], r, { dx: 3, dy: 4 }), [13, 9]);
  assert.deepEqual(placePoint([10, 5], r, { fx: true }), [0, 5]);
  const p = placePoint([10, 5], r, { rot: Math.PI / 2 });
  assert.ok(Math.abs(p[0] - 5) < 1e-9 && Math.abs(p[1] - 10) < 1e-9);
  assert.deepEqual(placedBounds(r, { s: 2 }), { x: -5, y: -5, w: 20, h: 20 });
});
