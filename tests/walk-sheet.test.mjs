import { test } from "node:test";
import assert from "node:assert/strict";
import { blank, grid, frame, usedCols, guessFrame, guessRows, toCheck, snapPeriod, asymmetry, oneSided, ASYM_WARN, makePlan, buildSheet, sheetJson, importNotes, LAYOUTS } from "../walk-sheet/core.js";
import { demoSheet } from "../walk-sheet/demo.js";

const at = (img, x, y) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];
function dot(img, x, y, c = [255, 0, 0]) { const i = (y * img.width + x) * 4; img.data.set([...c, 255], i); }

test("grid counts frames with offset and gaps", () => {
  const img = blank(2 + 3 * 24 + 2 * 2, 1 + 4 * 32 + 3 * 1);
  const g = grid(img, { fw: 24, fh: 32, ox: 2, oy: 1, gx: 2, gy: 1 });
  assert.equal(g.cols, 3); assert.equal(g.rows, 4);
});

test("frame copies and mirrors", () => {
  const img = blank(8, 4); dot(img, 0, 0); dot(img, 5, 1, [0, 255, 0]);
  const g = grid(img, { fw: 4, fh: 4 });
  assert.deepEqual(at(frame(img, g, 0, 0), 0, 0), [255, 0, 0, 255]);
  assert.deepEqual(at(frame(img, g, 0, 0, true), 3, 0), [255, 0, 0, 255]);
  assert.deepEqual(at(frame(img, g, 0, 1), 1, 1), [0, 255, 0, 255]);
});

test("usedCols ignores empty trailing frames", () => {
  const img = blank(16, 4); dot(img, 1, 1); dot(img, 6, 1);
  assert.equal(usedCols(img, grid(img, { fw: 4, fh: 4 }), 0), 2);
});

test("guessFrame reads the demo sheet (3x3 of 24x32) from its gutters or layout", () => {
  const { img } = demoSheet();
  const g = guessFrame(img);
  assert.equal(g.fw, 24); assert.equal(g.fh, 32);
});

test("guessFrame falls back to a common layout for a packed 4x4 sheet", () => {
  const img = blank(4 * 16, 4 * 24);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) dot(img, x, y);
  const g = guessFrame(img);
  assert.equal(g.fw, 16); assert.equal(g.fh, 24);
});

test("asymmetry: a symmetric front view scores 0, the demo's strap is flagged", () => {
  const img = blank(8, 8);
  for (let y = 2; y < 7; y++) { dot(img, 2, y); dot(img, 5, y); dot(img, 3, y, [0, 0, 255]); dot(img, 4, y, [0, 0, 255]); }
  assert.equal(asymmetry(img), 0);
  const d = demoSheet(), g = grid(d.img, { fw: 24, fh: 32 });
  assert.ok(oneSided(d.img, g, d.assign) > ASYM_WARN, "the satchel strap makes the front view one-sided");
  assert.ok(asymmetry(frame(d.img, g, 0, 1)) > ASYM_WARN);
  const plain = demoSheet({ strap: false });
  assert.ok(oneSided(plain.img, g, plain.assign) <= ASYM_WARN, "no strap: the walk cycle alone is not flagged");
});

test("makePlan mirrors a missing right row and reports it", () => {
  const { plan, notes } = makePlan(LAYOUTS.rpg.order, { down: 0, left: 1, up: 2 });
  assert.deepEqual(plan.map((p) => [p.dir, p.src, p.flip]), [["down", 0, false], ["left", 1, false], ["right", 1, true], ["up", 2, false]]);
  assert.match(notes.join(), /right is the left row mirrored/);
});

test("buildSheet pads, keeps feet on the bottom line, and writes rects", () => {
  const img = blank(4, 4); dot(img, 0, 3);           // one frame 4x4, pixel at the bottom-left
  const g = grid(img, { fw: 4, fh: 4 });
  const b = buildSheet(img, g, [{ dir: "down", src: 0, flip: false }, { dir: "right", src: 0, flip: true }], { frames: 1, outW: 6, outH: 8, pad: 1 });
  assert.equal(b.sheet.width, 8); assert.equal(b.sheet.height, 20);
  // frame placed at x = pad + (6-4)/2 = 2, y = pad + (8-4) = 5; pixel (0,3) -> (2,8)
  assert.deepEqual(at(b.sheet, 2, 8), [255, 0, 0, 255]);
  // mirrored row: pixel lands at the right edge of the 4-wide frame: x = 2 + 3 = 5, y = 10 + 1 + 4 + 3 = 18
  assert.deepEqual(at(b.sheet, 5, 18), [255, 0, 0, 255]);
  assert.equal(b.rects[1].name, "walk_right_0");
  const j = sheetJson(b, "hero");
  assert.deepEqual(j.animations.walk_right, ["hero_walk_right_0"]);
  assert.equal(j.frames.hero_walk_down_0.frame.x, 1);
  const notes = importNotes(b, "hero", ["down", "right"]);
  assert.match(notes, /Grid By Cell Size: 6 x 8, Offset 1 x 1, Padding 2 x 2/);
  assert.match(notes, /Hframes 1, Vframes 2/);
});

// ---- hand-placed sheets (audit 2026-12-12) ----
/** A 4-row sheet of 64 px frames whose sprites drift a few pixels, like hand-made sheets. Rows: down, up, left, right. */
function driftSheet(cols, rowShift = [0, 0, 0, 0]) {
  const img = { width: cols * 64, height: 256, data: new Uint8ClampedArray(cols * 64 * 256 * 4) };
  const put = (x, y, c) => { const i = (y * img.width + x) * 4; img.data.set([...c, 255], i); };
  for (let r = 0; r < 4; r++) for (let k = 0; k < cols; k++) {
    const ox = k * 64 + 22 + ((k * 7) % 4) - 1, oy = r * 64 + 20 + rowShift[r];
    for (let y = 0; y < 22; y++) for (let x = 0; x < 16; x++) {
      let c = [60, 70, 150];
      if (r === 0 && y < 8 && (x === 5 || x === 10)) c = [250, 250, 250];                 // front: two eyes
      if (r === 1 && y < 8) c = [90, 50, 30];                                              // back: hair
      if (r >= 2) { const side = r === 2 ? x : 15 - x; if (y < 8 && side < 4) c = [240, 190, 150]; if (side > 11 && y > 8) continue; }   // profiles
      put(ox + x, oy + y, c);
    }
  }
  return img;
}

test("frame size survives frames that drift a few pixels", () => {
  assert.deepEqual([guessFrame(driftSheet(6)).fw, guessFrame(driftSheet(6)).fh], [64, 64]);
  assert.equal(snapPeriod([...Array(384)].map((_, x) => [22, 85, 150, 215, 277, 342].some((s) => x >= s && x < s + 18))), 64);
});

test("ragged row spacing still finds the frame height from a clear width", () => {
  const g = guessFrame(driftSheet(2, [-10, 0, -6, 6]));
  assert.deepEqual([g.fw, g.fh], [64, 64]);
});

/** A 4-row walker drawn like real sheets: front (face, eyes), back (hair), and two side views with the face in front. */
function walkerSheet(order = ["down", "up", "left", "right"]) {
  const img = { width: 3 * 64, height: 256, data: new Uint8ClampedArray(3 * 64 * 256 * 4) };
  const put = (x, y, c) => { const i = (y * img.width + x) * 4; img.data.set([...c, 255], i); };
  const SKIN = [240, 190, 150], HAIR = [90, 50, 30], EYE = [20, 20, 30], BODY = [60, 70, 150];
  order.forEach((dir, r) => {
    for (let k = 0; k < 3; k++) {
      const ox = k * 64 + 24, oy = r * 64 + 20 + (k === 1 ? 1 : 0);
      for (let y = 0; y < 22; y++) for (let x = 0; x < 16; x++) {
        let c = BODY;
        if (y < 3) c = HAIR;
        else if (y < 9) {
          if (dir === "down") c = (y === 5 && (x === 5 || x === 10)) ? EYE : SKIN;
          else if (dir === "up") c = HAIR;
          else { const f = dir === "left" ? x : 15 - x; c = f < 6 ? (f === 2 && y === 5 ? EYE : SKIN) : HAIR; }
        }
        put(ox + x, oy + y, c);
      }
    }
  });
  return img;
}
const flipped = (img) => {
  const out = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data.length) };
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++)
    out.data.set(img.data.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 4), (y * img.width + img.width - 1 - x) * 4);
  return out;
};
const rowsOf = (img) => guessRows(img, grid(img, { fw: 64, fh: 64 }));

test("rows are read from the sheet: lopsided side views, the face on the front, the face leading each profile", () => {
  const g = rowsOf(walkerSheet());
  assert.deepEqual(g.assign, { down: 0, up: 1, left: 2, right: 3 });
  assert.ok(g.frontSure && g.sideSure);
  assert.match(g.why, /rows 3 and 4 are side views/);
  assert.match(g.why, /row 1 shows the face/);
  assert.equal(toCheck(g), "");
});

test("the row guess follows the art, not the usual order", () => {
  assert.deepEqual(rowsOf(walkerSheet(["up", "left", "down", "right"])).assign, { up: 0, left: 1, down: 2, right: 3 });
  assert.deepEqual(rowsOf(walkerSheet(["right", "left", "up", "down"])).assign, { right: 0, left: 1, up: 2, down: 3 });
  // the same sheet flipped left-right: the side rows swap
  assert.deepEqual(rowsOf(flipped(walkerSheet())).assign, { down: 0, up: 1, left: 3, right: 2 });
});

test("a front and back that look alike leave down and up for the user to check", () => {
  const img = walkerSheet();
  // paint the back view's head like the front's: now nothing tells them apart
  img.data.copyWithin(64 * img.width * 4, 0, 64 * img.width * 4);
  const g = rowsOf(img);
  assert.equal(g.frontSure, false);
  assert.match(toCheck(g), /down and up/);
});

test("no lopsided side rows, no row guess", () => {
  const img = walkerSheet();
  // turn row 4 into a second front view: only one side view is left
  img.data.copyWithin(192 * img.width * 4, 0, 64 * img.width * 4);
  assert.equal(rowsOf(img), null);
});

test("a 3-row sheet finds its one side view", () => {
  const { img, fw, fh } = demoSheet(), g = guessRows(img, grid(img, { fw, fh }));
  assert.equal(g.assign.down, 0); assert.equal(g.assign.up, 2);
  assert.ok(g.assign.left === 1 || g.assign.right === 1);
});
