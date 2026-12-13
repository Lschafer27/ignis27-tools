import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RATE, LOOPS, SOUNDS, SOUND_IDS, PRESETS, CHIME_NOTES, renderLoop, renderThunder, renderChime, rms, peak, loopify,
  encodeMix, decodeMix, fullMix, presetName, sleepGain, nextEventIn, chimeCluster, gainOf, rng,
} from "../rainlight/ambience.js";

const finite = (buf) => buf.every((v) => Number.isFinite(v));

for (const id of Object.keys(LOOPS)) {
  test(`${id}: a seamless stereo loop of the right length and loudness`, () => {
    const { l, r } = renderLoop(id, 7);
    const n = Math.round(LOOPS[id].seconds * RATE);
    assert.equal(l.length, n); assert.equal(r.length, n);
    assert.ok(finite(l) && finite(r), "no NaN or Infinity");
    assert.ok(peak(l) <= 0.951 && peak(r) <= 0.951, "never clips");
    const loud = (rms(l) + rms(r)) / 2;
    assert.ok(loud > LOOPS[id].rms * 0.5 && loud < LOOPS[id].rms * 1.05, `${id} rms ${loud.toFixed(3)}`);
    // Seamless: the jump from the last sample to the first is no bigger than the sound's ordinary step size.
    let steps = 0;
    for (let i = 1; i < l.length; i++) steps += Math.abs(l[i] - l[i - 1]);
    const typical = steps / (l.length - 1);
    assert.ok(Math.abs(l[0] - l[l.length - 1]) < typical * 12 + 0.02, `${id} loop seam`);
  });
}

test("the same seed makes the same sound, another seed a different one", () => {
  assert.deepEqual(renderLoop("rain", 3).l.slice(0, 500), renderLoop("rain", 3).l.slice(0, 500));
  assert.notDeepEqual(renderLoop("rain", 3).l.slice(0, 500), renderLoop("rain", 4).l.slice(0, 500));
});

test("loopify blends the tail into the head", () => {
  const buf = Float32Array.from({ length: 14 }, (_, i) => i);
  const out = loopify(buf, 10, 4);
  assert.equal(out.length, 10);
  assert.equal(out[0], 10);              // all tail at the seam: runs straight on from out[9] = 9
  assert.equal(out[9], 9);
});

test("thunder rolls away to silence; chimes ring and fade", () => {
  const { l } = renderThunder(2);
  assert.ok(finite(l) && peak(l) <= 0.951);
  assert.ok(rms(l.subarray(0, RATE * 2)) > rms(l.subarray(l.length - RATE)) * 4);
  assert.ok(Math.abs(l[l.length - 1]) < 1e-9, "ends silent");
  for (const note of CHIME_NOTES) {
    const c = renderChime(note, 1);
    assert.ok(finite(c.l) && peak(c.l) < 0.95 && peak(c.l) > 0.05);
    assert.ok(rms(c.l.subarray(0, RATE / 2)) > rms(c.l.subarray(c.l.length - RATE / 2)) * 20);
  }
});

test("every sound has a label and group, and every preset only names real sounds", () => {
  for (const s of SOUNDS) { assert.ok(s.label && s.group && s.hint); assert.ok(s.kind === "events" || LOOPS[s.id], s.id); }
  for (const p of PRESETS) for (const id of Object.keys(p.mix)) assert.ok(SOUND_IDS.includes(id), `${p.id}: ${id}`);
});

test("mixes round-trip through text, ignoring junk and clamping", () => {
  const m = fullMix({ rain: 0.7, clock: 0.35 });
  assert.equal(encodeMix(m), "rain=70,clock=35");
  assert.deepEqual(decodeMix("rain=70,clock=35"), m);
  const odd = decodeMix("rain=250,bogus=40,wind=-5,fire=abc");
  assert.equal(odd.rain, 1); assert.equal(odd.wind, 0); assert.equal(odd.fire, 0); assert.equal(odd.bogus, undefined);
  assert.equal(presetName(fullMix(PRESETS[0].mix)), PRESETS[0].name);
  assert.equal(presetName(fullMix({ rain: 0.12 })), "");
});

test("sleep timer holds full volume, then fades gently to zero", () => {
  assert.equal(sleepGain(100, 0), 1);
  assert.equal(sleepGain(0, 1800), 1);
  assert.equal(sleepGain(1800 - 91, 1800), 1);
  const mid = sleepGain(1800 - 45, 1800);
  assert.ok(mid > 0.4 && mid < 0.6);
  assert.equal(sleepGain(1800, 1800), 0);
  for (let t = 1700; t < 1800; t += 5) assert.ok(sleepGain(t + 5, 1800) <= sleepGain(t, 1800));
});

test("event timing: rarer when quiet, never too close", () => {
  const rnd = rng(9);
  const avg = (v) => { let s = 0; for (let i = 0; i < 2000; i++) s += nextEventIn(rnd, "thunder", v); return s / 2000; };
  assert.ok(avg(0.1) > avg(1) * 1.8);
  for (let i = 0; i < 500; i++) assert.ok(nextEventIn(rnd, "chimes", 1) >= 0.8);
  for (let i = 0; i < 200; i++) {
    const c = chimeCluster(rnd);
    assert.ok(c.length >= 1 && c.length <= 3 && c[0].delay === 0 && c.every((n) => CHIME_NOTES[n.note]));
  }
  assert.equal(gainOf(0.5), 0.25); assert.equal(gainOf(2), 1);
});
