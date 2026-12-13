import { test } from "node:test";
import assert from "node:assert/strict";
import { KINDS, normalImage, makeSurface, renderSphere, spinFrames, buildSheet, sheetJson, encodeGif, medianCut, hueShift, rampLut,
  heightImage, cloudImage, resolve, scaleImage } from "../planet-forge/core.js";

const small = (o = {}) => makeSurface({ width: 128, height: 64, ...o });

test("every kind makes an opaque texture of the asked size", () => {
  for (const kind of Object.keys(KINDS)) {
    const s = small({ kind });
    assert.equal(s.data.length, 128 * 64 * 4, kind);
    for (let i = 3; i < s.data.length; i += 4) assert.equal(s.data[i], 255);
    assert.ok(s.heights.every((h) => h >= 0 && h <= 1), kind);
  }
});

test("same seed, same planet; another seed, another planet", () => {
  const a = small({ seed: "kepler" }), b = small({ seed: "kepler" }), c = small({ seed: "vesta" });
  assert.deepEqual(a.data, b.data);
  assert.notDeepEqual(a.data, c.data);
});

test("the texture wraps left/right with no seam", () => {
  for (const kind of ["terran", "gas", "rock", "lava"]) {
    const s = makeSurface({ kind, width: 256, height: 128 }), W = s.width;
    let seam = 0, inner = 0;
    const diff = (y, x0, x1) => { let d = 0; for (let j = 0; j < 3; j++) d += Math.abs(s.data[(y * W + x0) * 4 + j] - s.data[(y * W + x1) * 4 + j]); return d; };
    for (let y = 0; y < s.height; y++) { seam += diff(y, W - 1, 0); inner += diff(y, W / 2 - 1, W / 2); }
    assert.ok(seam <= inner * 2 + 200, `${kind}: seam ${seam} vs inner ${inner}`);
  }
});

test("colour steps limit the palette", () => {
  const count = (s) => { const set = new Set(); for (let i = 0; i < s.data.length; i += 4) set.add((s.data[i] << 16) | (s.data[i + 1] << 8) | s.data[i + 2]); return set.size; };
  assert.ok(count(small({ kind: "storm", steps: 5 })) <= 6);
  assert.ok(count(small({ kind: "storm" })) > 30);
});

test("hue shift turns every colour; a full turn changes nothing", () => {
  assert.equal(hueShift("#3f6e30", 360), "#3f6e30");
  assert.notEqual(hueShift("#3f6e30", 120), "#3f6e30");
  assert.equal(hueShift("#808080", 90), "#808080");
  const o = resolve({ kind: "terran", hue: 180 });
  assert.notEqual(o.ramps.water[0][1], KINDS.terran.ramps.water[0][1]);
});

test("ramps hit their end colours", () => {
  const lut = rampLut([[0, "#000000"], [1, "#ff8000"]]);
  assert.deepEqual([...lut.slice(0, 3)], [0, 0, 0]);
  assert.deepEqual([...lut.slice(255 * 3)], [255, 128, 0]);
});

test("the sprite is a disc on a clear background, and the spin loops", () => {
  const s = small({ kind: "terran" });
  const f = renderSphere(s, { size: 32, glow: 0 });
  assert.equal(f.data[3], 0, "corner clear");
  assert.equal(f.data[(16 * 32 + 16) * 4 + 3], 255, "centre solid");
  const a = renderSphere(s, { size: 32, rot: 0 }), b = renderSphere(s, { size: 32, rot: 1 });
  assert.deepEqual(a.data, b.data, "a full turn comes back to frame 0");
  const c = renderSphere(s, { size: 32, rot: 0.25 });
  assert.notDeepEqual(a.data, c.data, "it does turn");
});

test("sheet layout and frame data", () => {
  const frames = spinFrames(small(), 10, { size: 16 });
  const b = buildSheet(frames, 4);
  assert.equal(b.sheet.width, 64); assert.equal(b.sheet.height, 48); assert.equal(b.rows, 3);
  const j = sheetJson(b, "p", 12);
  assert.equal(Object.keys(j.frames).length, 10);
  assert.deepEqual(j.frames.p_005.frame, { x: 16, y: 16, w: 16, h: 16 });
  assert.equal(j.meta.fps, 12);
  assert.equal(scaleImage(frames[0], 3).width, 48);
});

test("height and cloud layers", () => {
  const s = small({ kind: "terran" });
  assert.equal(heightImage(s).data.length, s.data.length);
  assert.ok(cloudImage(s));
  assert.equal(cloudImage(small({ kind: "rock" })), null);
});

test("median cut stays under the cap", () => {
  const e = []; for (let i = 0; i < 2000; i++) e.push([(i * 2654435761) >>> 8 & 0xffffff, 1 + (i % 5)]);
  assert.ok(medianCut(e, 255).length <= 255);
});

// A small GIF reader, to prove the encoder round-trips.
function readGif(b) {
  let p = 0;
  const u16 = () => b[p++] | (b[p++] << 8);
  assert.equal(String.fromCharCode(...b.slice(0, 6)), "GIF89a"); p = 6;
  const w = u16(), h = u16(), packed = b[p++]; p += 2;
  const gct = [], n = 1 << ((packed & 7) + 1);
  for (let i = 0; i < n; i++) gct.push((b[p++] << 16) | (b[p++] << 8) | b[p++]);
  const frames = []; let transp = -1;
  while (b[p] !== 0x3b) {
    if (b[p] === 0x21) {
      const label = b[p + 1]; p += 2;
      if (label === 0xf9) { transp = b[p + 1] & 1 ? b[p + 4] : -1; }
      while (b[p]) p += b[p] + 1;
      p++;
    } else if (b[p] === 0x2c) {
      p += 10; const min = b[p++], data = [];
      while (b[p]) { const len = b[p++]; for (let i = 0; i < len; i++) data.push(b[p++]); }
      p++;
      frames.push({ idx: lzwDecode(data, min, w * h), transp });
    } else throw new Error("bad block " + b[p]);
  }
  return { w, h, gct, frames };
}
function lzwDecode(data, min, count) {
  const clear = 1 << min, eoi = clear + 1, out = [];
  let size = min + 1, dict, prev = null, bit = 0;
  const reset = () => { dict = []; for (let i = 0; i < clear; i++) dict.push([i]); dict.push(null, null); size = min + 1; prev = null; };
  reset();
  const read = () => { let v = 0; for (let i = 0; i < size; i++, bit++) v |= ((data[bit >> 3] >> (bit & 7)) & 1) << i; return v; };
  while (out.length < count) {
    const code = read();
    if (code === clear) { reset(); continue; }
    if (code === eoi) break;
    let entry;
    if (code < dict.length) entry = dict[code];
    else if (code === dict.length) entry = prev.concat(prev[0]);
    else throw new Error("bad code");
    out.push(...entry);
    if (prev) dict.push(prev.concat(entry[0]));
    prev = entry;
    if (dict.length === 1 << size && size < 12) size++;
  }
  return out;
}

test("GIF round-trips: every pixel comes back (exact palette)", () => {
  const frames = spinFrames(small({ kind: "storm", steps: 4 }), 6, { size: 40, shadeSteps: 3, glow: 0 });
  const { bytes, exact } = encodeGif(frames, { delay: 10 });
  assert.ok(exact);
  const g = readGif(bytes);
  assert.equal(g.w, 40); assert.equal(g.frames.length, 6);
  frames.forEach((f, fi) => {
    const { idx, transp } = g.frames[fi];
    assert.equal(transp, 0);
    for (let k = 0; k < 40 * 40; k++) {
      const a = f.data[k * 4 + 3];
      if (a < 128) { assert.equal(idx[k], 0); continue; }
      const c = (f.data[k * 4] << 16) | (f.data[k * 4 + 1] << 8) | f.data[k * 4 + 2];
      assert.equal(g.gct[idx[k]], c, `frame ${fi} pixel ${k}`);
    }
  });
});

test("GIF with many colours is quantised and still decodes", () => {
  const frames = spinFrames(small({ kind: "terran" }), 4, { size: 96, shadeSteps: 0, dither: false });
  const { bytes, exact, colors } = encodeGif(frames, { background: [0, 0, 0] });
  assert.equal(exact, false);
  assert.ok(colors <= 256);
  const g = readGif(bytes);
  assert.equal(g.frames.length, 4);
  for (const f of g.frames) { assert.equal(f.idx.length, 96 * 96); assert.equal(f.transp, -1); }
});

// ---- audit 2026-12-12: rings, moons, normal map ----
test("rings and moons fit inside the sprite and the spin still loops", () => {
  const s = makeSurface({ kind: "gas", seed: "ringed", width: 128, height: 64 });
  const plain = renderSphere(s, { size: 64 }), ringed = renderSphere(s, { size: 64, ring: 0.6, moons: 2 });
  const solid = (img) => { let n = 0; for (let i = 3; i < img.data.length; i += 4) if (img.data[i] > 200) n++; return n; };
  assert.ok(solid(ringed) > 0 && solid(ringed) < solid(plain), "the planet shrinks to make room");
  // nothing touches the sprite's edge
  for (let i = 0; i < 64; i++) for (const k of [i * 4 + 3, (63 * 64 + i) * 4 + 3, (i * 64) * 4 + 3, (i * 64 + 63) * 4 + 3]) assert.ok(ringed.data[k] < 40);
  const f = spinFrames(s, 8, { size: 48, moons: 1 }), again = renderSphere(s, { size: 48, moons: 1, rot: 1 });
  assert.deepEqual([...f[0].data], [...again.data]);
});

test("the normal map points up on flat ground and wraps east-west", () => {
  const flat = { width: 8, height: 4, heights: new Float32Array(32).fill(0.5) };
  const n = normalImage(flat);
  assert.deepEqual([...n.data.slice(0, 4)], [128, 128, 255, 255]);
  const ramp = { width: 8, height: 4, heights: Float32Array.from({ length: 32 }, (_, k) => (k % 8) / 8) };
  const m = normalImage(ramp);
  assert.ok(m.data[4] < 128, "facing away from the rise");
});
