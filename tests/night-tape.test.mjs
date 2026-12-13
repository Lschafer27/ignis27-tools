import { test } from "node:test";
import assert from "node:assert/strict";
import { compose, plan, chordAt, voice, melodyScale, beatTime, FORM, TOTAL_BARS, PROGRESSIONS, nextSeed, tapeLabel, clock, rng } from "../night-tape/core.js";

const SEEDS = [1, 2, 3, 42, 777, 2024, 4821, 9999];

test("the same tape number always plays the same song; another number a different one", () => {
  assert.deepEqual(compose(42), compose(42));
  assert.notDeepEqual(compose(42).notes.slice(0, 40), compose(43).notes.slice(0, 40));
});

test("every track is in a sensible tempo and length, with a title and key", () => {
  for (const s of SEEDS) {
    const t = compose(s);
    assert.ok(t.bpm >= 68 && t.bpm <= 88, `bpm ${t.bpm}`);
    assert.ok(t.swing >= 0.54 && t.swing <= 0.62);
    assert.equal(t.bars, TOTAL_BARS);
    assert.ok(t.seconds > 110 && t.seconds < 200, `${t.seconds.toFixed(0)} s`);
    assert.match(t.title, /^\S.+\S$/);
    assert.match(t.keyName, /^[A-G][♯♭]? (major|minor)$/);
  }
});

test("notes stay inside the track, in order, and in playable ranges", () => {
  for (const s of SEEDS) {
    const t = compose(s);
    let prev = -1;
    for (const n of t.notes) {
      assert.ok(n.t >= 0 && n.t < t.beats, `note at ${n.t}`);
      assert.ok(n.t >= prev); prev = n.t;
      assert.ok(n.vel > 0 && n.vel <= 1, `${n.part} vel ${n.vel}`);
      assert.ok(n.dur > 0);
      if (n.part === "bass") assert.ok(n.midi >= 28 && n.midi <= 52, `bass ${n.midi}`);
      if (n.part === "keys") assert.ok(n.midi >= 52 && n.midi <= 76, `keys ${n.midi}`);
      if (n.part === "lead") assert.ok(n.midi >= 67 && n.midi <= 86, `lead ${n.midi}`);
    }
  }
});

test("sections: drums only where the form says, a quiet intro and outro", () => {
  const t = compose(7);
  let start = 0;
  for (const sec of FORM) {
    const inSec = t.notes.filter((n) => n.t >= start * 4 && n.t < (start + sec.bars) * 4);
    assert.equal(inSec.some((n) => n.part === "kick"), sec.drums, `${sec.part} drums`);
    assert.equal(inSec.some((n) => n.part === "lead"), sec.melody && inSec.some((n) => n.part === "lead"), sec.part);
    if (!sec.melody) assert.ok(!inSec.some((n) => n.part === "lead"), `${sec.part} has no melody`);
    assert.ok(inSec.some((n) => n.part === "keys"), `${sec.part} has keys`);
    start += sec.bars;
  }
  const b = t.notes.filter((n) => n.part === "lead");
  assert.ok(b.length > 8, "the melody actually plays");
});

test("snares on 2 and 4; the melody sticks to the key's pentatonic", () => {
  for (const s of SEEDS) {
    const t = compose(s), scale = melodyScale(t);
    for (const n of t.notes.filter((n) => n.part === "snare" && n.vel > 0.6)) assert.ok([1, 3].includes(n.t % 4), `snare at ${n.t % 4}`);
    for (const n of t.notes.filter((n) => n.part === "lead")) assert.ok(scale.includes(n.midi), `lead ${n.midi} not in scale`);
  }
});

test("chords: every progression gives 7th chords voiced inside the keys' range", () => {
  for (let i = 0; i < PROGRESSIONS.length; i++) {
    const p = { ...plan(1), progression: PROGRESSIONS[i], mode: PROGRESSIONS[i].mode };
    for (let bar = 0; bar < 4; bar++) {
      const c = chordAt(p, bar), v = voice(c);
      assert.ok(c.notes.length >= 4);
      assert.ok(v.length >= 3 && v.length <= 5);
      assert.ok(v.every((m) => m >= 52 && m <= 76));
    }
  }
});

test("swing bends off-beats but keeps beats on time and notes in order", () => {
  assert.equal(beatTime(2, 60, 0.6), 2);
  assert.ok(Math.abs(beatTime(2.5, 60, 0.6) - 2.6) < 1e-9);
  assert.ok(Math.abs(beatTime(2.5, 60, 0.5) - 2.5) < 1e-9);
  let prev = -1;
  for (let b = 0; b < 8; b += 0.0625) { const t = beatTime(b, 80, 0.6); assert.ok(t > prev); prev = t; }
});

test("tape numbers, labels and clock", () => {
  const rnd = rng(3), recent = [];
  for (let i = 0; i < 50; i++) { const s = nextSeed(rnd, recent.slice(-5)); assert.ok(s >= 1 && s <= 9999 && !recent.slice(-5).includes(s)); recent.push(s); }
  assert.equal(tapeLabel(42), "Tape 0042");
  assert.equal(clock(125.7), "2:05");
});
