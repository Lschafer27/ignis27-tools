// Rainlight's radio (it began as Night Tape): lofi that composes as it plays. This file is the composer: from a seed it writes a whole track
// (key, tempo, a jazzy chord loop, drums, bass, a little melody, sections that come and go) as a list of notes. It is
// pure and seeded, so Node tests check the music and the same tape number always plays the same song. MIT licence.

/** Seeded random in [0, 1) (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];

export const NOTE_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
export const midiToHz = (m) => 440 * 2 ** ((m - 69) / 12);

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];   // natural minor (aeolian)

/**
 * Chord loops, by scale degree (0 = I/i). `q` is the chord's colour as semitones above its root; every one is a 7th or
 * richer, which is most of the lofi sound.
 */
const Q = { maj9: [0, 4, 7, 11, 14], maj7: [0, 4, 7, 11], m9: [0, 3, 7, 10, 14], m7: [0, 3, 7, 10], dom9: [0, 4, 7, 10, 14], dom13: [0, 4, 10, 14, 21], m7b5: [0, 3, 6, 10] };
export const PROGRESSIONS = [
  { mode: "major", name: "ii–V–I–vi", chords: [[1, "m9"], [4, "dom13"], [0, "maj9"], [5, "m9"]] },
  { mode: "major", name: "I–vi–ii–V", chords: [[0, "maj7"], [5, "m7"], [1, "m9"], [4, "dom9"]] },
  { mode: "major", name: "IV–iii–ii–I", chords: [[3, "maj9"], [2, "m7"], [1, "m9"], [0, "maj9"]] },
  { mode: "major", name: "vi–ii–V–I", chords: [[5, "m9"], [1, "m9"], [4, "dom13"], [0, "maj7"]] },
  { mode: "major", name: "I–IV", chords: [[0, "maj9"], [0, "maj9"], [3, "maj9"], [3, "maj7"]] },
  { mode: "minor", name: "i–iv–VII–III", chords: [[0, "m9"], [3, "m9"], [6, "dom9"], [2, "maj9"]] },
  { mode: "minor", name: "i–VI–iv–v", chords: [[0, "m7"], [5, "maj7"], [3, "m9"], [4, "m7"]] },
  { mode: "minor", name: "ii°–v–i", chords: [[1, "m7b5"], [4, "m7"], [0, "m9"], [0, "m9"]] },
];

const ADJ = ["Late", "Quiet", "Slow", "Soft", "Blue", "Paper", "Velvet", "Sleepy", "Rainy", "Faded", "Warm", "Hazy", "Little", "Lamplit", "Low", "Window"];
const NOUN = ["Tea", "Static", "Streetlights", "Notebook", "Kettle", "Sunday", "Moths", "Radiator", "Library", "Bus Stop", "Lanterns", "Daydream", "Laundromat", "Garden", "Snowfall", "Postcards", "Train", "Balcony"];
const TIME = ["3 a.m.", "2 a.m.", "Midnight", "Dusk", "Rain Day", "Night Shift", "After Hours", "First Snow"];

/** Bars in each part of a track, and what plays there. */
export const FORM = [
  { part: "intro", bars: 4, keys: true, drums: false, bass: false, melody: false },
  { part: "a", bars: 8, keys: true, drums: true, bass: true, melody: false },
  { part: "b", bars: 8, keys: true, drums: true, bass: true, melody: true },
  { part: "break", bars: 4, keys: true, drums: false, bass: true, melody: true },
  { part: "a", bars: 8, keys: true, drums: true, bass: true, melody: false },
  { part: "b", bars: 8, keys: true, drums: true, bass: true, melody: true },
  { part: "outro", bars: 4, keys: true, drums: false, bass: false, melody: false },
];
export const TOTAL_BARS = FORM.reduce((s, f) => s + f.bars, 0);

/** Everything about a track except its notes. */
export function plan(seed) {
  const rnd = rng(seed * 7919 + 17);
  const prog = pick(rnd, PROGRESSIONS);
  const key = Math.floor(rnd() * 12);
  const bpm = 68 + Math.floor(rnd() * 21);              // 68–88
  const swing = 0.54 + rnd() * 0.08;                     // where the off-beat 8th lands (0.5 = straight)
  const lead = pick(rnd, ["kalimba", "flute", "keys"]);
  const title = rnd() < 0.4 ? `${pick(rnd, TIME)} ${pick(rnd, NOUN)}` : `${pick(rnd, ADJ)} ${pick(rnd, NOUN)}`;
  return { seed, title, key, keyName: `${NOTE_NAMES[key]} ${prog.mode}`, mode: prog.mode, progression: prog, bpm, swing, lead };
}

/** The chord for bar b: its root (MIDI, around C3) and its notes. */
export function chordAt(p, bar) {
  const scale = p.mode === "major" ? MAJOR : MINOR;
  const [degree, quality] = p.progression.chords[bar % p.progression.chords.length];
  const root = 48 + p.key + scale[degree];
  const r = root > 55 ? root - 12 : root;
  return { root: r, quality, notes: Q[quality].map((s) => r + s) };
}

/** Spreads a chord into a comfortable piano voicing: no lower than E3, at most 5 notes, root left to the bass. */
export function voice(chord) {
  const tones = chord.notes.slice(1);
  const out = tones.map((n) => { let m = n; while (m < 52) m += 12; while (m > 76) m -= 12; return m; });
  return [...new Set(out)].sort((a, b) => a - b).slice(0, 5);
}

/** The key's pentatonic notes in the melody's range (MIDI 67–86). */
export function melodyScale(p) {
  const steps = p.mode === "major" ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10];
  const out = [];
  for (let m = 60; m <= 90; m++) if (steps.includes((m - p.key + 120) % 12) && m >= 67 && m <= 86) out.push(m);
  return out;
}

/**
 * The whole track as notes. Times are in beats (a bar is 4 beats); `swing` is applied by the player, which knows which
 * beats are off-beats. Each note: { t, dur, part: kick|snare|hat|keys|bass|lead, midi?, vel }.
 */
export function compose(seed) {
  const p = plan(seed), rnd = rng(seed * 104729 + 3), notes = [];
  const add = (n) => notes.push(n);

  // Two drum patterns per track (16 sixteenths): kicks and ghost kicks, snares on 2 and 4.
  const kickA = pick(rnd, [[0, 10], [0, 7, 10], [0, 9], [0, 6, 10]]);
  const kickB = pick(rnd, [[0, 10, 14], [0, 7], [0, 3, 10]]);
  const hatSkip = rnd() < 0.5;                            // some tracks leave out a hat or two for air
  // A melody motif: a 2-bar phrase of (sixteenth, scale step) the B sections repeat with small changes.
  const scale = melodyScale(p);
  const motif = [];
  for (let s = 0; s < 32; s += 2 + Math.floor(rnd() * 4)) if (rnd() < 0.62) motif.push([s, Math.floor(rnd() * scale.length), 2 + Math.floor(rnd() * 4)]);
  if (!motif.length) motif.push([0, 2, 4]);

  let bar = 0;
  for (const sec of FORM) {
    for (let i = 0; i < sec.bars; i++, bar++) {
      const t0 = bar * 4, chord = chordAt(p, bar), last = i === sec.bars - 1;
      const fade = sec.part === "intro" ? 0.55 + 0.45 * (i / sec.bars) : sec.part === "outro" ? 1 - 0.7 * (i / sec.bars) : 1;

      if (sec.keys) {
        // The chord on 1, sometimes pushed early or re-struck on the "and" of 2.
        const v = voice(chord), push = rnd() < 0.25 ? -0.25 : 0;
        v.forEach((m, k) => add({ t: Math.max(0, t0 + push + k * 0.012), dur: 3.6, part: "keys", midi: m, vel: (0.55 + rnd() * 0.15) * fade }));
        if (rnd() < 0.35) v.slice(-3).forEach((m) => add({ t: t0 + 2.5, dur: 1.4, part: "keys", midi: m, vel: 0.35 * fade }));
      }
      if (sec.bass) {
        add({ t: t0, dur: 1.6, part: "bass", midi: chord.root - 12, vel: 0.85 });
        const fifth = chord.root - 12 + 7;
        if (rnd() < 0.7) add({ t: t0 + 2.5, dur: 0.9, part: "bass", midi: rnd() < 0.6 ? fifth : chord.root - 12, vel: 0.65 });
        if (last || rnd() < 0.25) {
          const next = chordAt(p, bar + 1).root - 12;
          add({ t: t0 + 3.5, dur: 0.45, part: "bass", midi: next + (next > chord.root - 12 ? -1 : 1), vel: 0.55 });   // a passing note into the next bar
        }
      }
      if (sec.drums) {
        const kicks = i % 4 === 3 ? kickB : kickA;
        for (const s of kicks) add({ t: t0 + s / 4, dur: 0.5, part: "kick", vel: s === 0 ? 1 : 0.75 + rnd() * 0.15 });
        for (const b of [1, 3]) add({ t: t0 + b, dur: 0.4, part: "snare", vel: 0.8 + rnd() * 0.15 });
        if (last && rnd() < 0.7) for (const s of [13, 14, 15]) add({ t: t0 + s / 4, dur: 0.2, part: "snare", vel: 0.25 + (s - 13) * 0.15 });
        for (let e = 0; e < 8; e++) {
          if (hatSkip && (e === 3 || e === 7) && rnd() < 0.6) continue;
          add({ t: t0 + e / 2, dur: 0.1, part: "hat", vel: (e % 2 ? 0.35 : 0.55) + rnd() * 0.15 });
        }
      }
      if (sec.melody) {
        const half = (bar % 2) * 16;
        for (const [s, step, len] of motif) {
          if (s < half || s >= half + 16) continue;
          if (sec.part === "break" && rnd() < 0.5) continue;           // sparser in the break
          let k = step + (i >= 4 && rnd() < 0.3 ? pick(rnd, [-1, 1]) : 0);   // second half: small variations
          k = Math.max(0, Math.min(scale.length - 1, k));
          // Lean on chord tones: nudge to the nearest note that's in the chord, if one is a step away.
          const inChord = (m) => chord.notes.some((c) => (c - m) % 12 === 0);
          let m = scale[k];
          if (!inChord(m)) m = [scale[k - 1], scale[k + 1]].find((x) => x !== undefined && inChord(x)) ?? m;
          add({ t: t0 + (s - half) / 4, dur: len / 4 + 0.1, part: "lead", midi: m, vel: 0.5 + rnd() * 0.2 });
        }
      }
    }
  }
  notes.sort((a, b) => a.t - b.t);
  return { ...p, bars: TOTAL_BARS, beats: TOTAL_BARS * 4, seconds: (TOTAL_BARS * 4 * 60) / p.bpm, notes };
}

/** Where a beat lands in seconds at a tempo, with swing on the off-beat 8ths. */
export function beatTime(beat, bpm, swing) {
  // Swing bends time inside each beat: its middle (the off-beat 8th) moves to `swing`, the beat itself stays put,
  // and everything between follows in a straight line, so order is always kept.
  const b = Math.floor(beat), f = beat - b;
  const g = f <= 0.5 ? (f / 0.5) * swing : swing + ((f - 0.5) / 0.5) * (1 - swing);
  return ((b + g) * 60) / bpm;
}

/** "Side A · Tape 4821": a short label for a seed. */
export const tapeLabel = (seed) => `Tape ${String(seed).padStart(4, "0")}`;

/** A fresh tape number that isn't one of the last few. */
export function nextSeed(rnd, recent = []) {
  for (let i = 0; i < 20; i++) {
    const s = 1 + Math.floor(rnd() * 9999);
    if (!recent.includes(s)) return s;
  }
  return 1 + Math.floor(rnd() * 9999);
}

/** m:ss */
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
