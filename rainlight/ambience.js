// Rainlight: the café's ambience, every sound made from scratch (noise, filters and envelopes), so there are no
// recordings to license and the tool works offline. This file is the pure part: each recipe renders a seamless stereo
// loop (or a one-shot) into Float32Arrays, with a seeded random so the same seed always gives the same sound. No DOM,
// no Web Audio: Node tests check every sound. MIT licence.

export const RATE = 32000;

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

// ---- noise ----

export function white(n, rnd) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = rnd() * 2 - 1;
  return out;
}

/** Pink (1/f) noise, Paul Kellet's filter. */
export function pink(n, rnd) {
  const out = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = rnd() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return out;
}

/** Brown (1/f²) noise: a leaky running sum of white noise. */
export function brown(n, rnd) {
  const out = new Float32Array(n);
  let x = 0;
  for (let i = 0; i < n; i++) {
    x = (x + 0.02 * (rnd() * 2 - 1)) / 1.02;
    out[i] = x * 3.5;
  }
  return out;
}

// ---- filters (RBJ biquads) ----

export class Biquad {
  constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0; }
  set(type, freq, q = 0.707) {
    const w = (2 * Math.PI * Math.min(freq, RATE * 0.45)) / RATE, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
    let b0, b1, b2;
    if (type === "lowpass") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
    else if (type === "highpass") { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
    else { b0 = al; b1 = 0; b2 = -al; }   // bandpass, 0 dB peak
    const a0 = 1 + al;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * c) / a0; this.a2 = (1 - al) / a0;
    return this;
  }
  step(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
  run(buf) {
    for (let i = 0; i < buf.length; i++) buf[i] = this.step(buf[i]);
    return buf;
  }
}

const filt = (buf, type, f, q) => new Biquad().set(type, f, q).run(buf);

/** A slow wandering value in [-1, 1]: a few sines at random rates and phases. */
export function drift(rnd, slowest = 0.05, fastest = 0.3) {
  const parts = [0, 1, 2].map(() => ({ f: slowest + rnd() * (fastest - slowest), p: rnd() * Math.PI * 2 }));
  return (t) => parts.reduce((s, k) => s + Math.sin(2 * Math.PI * k.f * t + k.p), 0) / 3;
}

// ---- shaping ----

/**
 * Turns `n + fade` samples into a seamless loop of `n`: the tail past n fades into the head, so the end runs straight
 * on into the start.
 */
export function loopify(buf, n, fade) {
  const out = buf.slice(0, n);
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    out[i] = buf[i] * t + buf[n + i] * (1 - t);
  }
  return out;
}

export function rms(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

export function peak(buf) {
  let p = 0;
  for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i]));
  return p;
}

/** Scales both channels together to a loudness (RMS), then keeps the peak under 0.95. */
export function level(l, r, target) {
  const now = Math.max(1e-9, (rms(l) + rms(r)) / 2);
  let k = target / now;
  const p = Math.max(peak(l), peak(r)) * k;
  if (p > 0.95) k *= 0.95 / p;
  for (let i = 0; i < l.length; i++) { l[i] *= k; r[i] *= k; }
  return { l, r };
}

const secs = (s) => Math.round(s * RATE);
const mix = (a, b, kb = 1) => { for (let i = 0; i < a.length; i++) a[i] += b[i] * kb; return a; };

/** A decaying sine "tick" added into buf at sample `at`. */
function ping(buf, at, freq, decaySec, amp) {
  const n = Math.min(buf.length - at, secs(decaySec * 6));
  const w = (2 * Math.PI * freq) / RATE, k = Math.exp(-1 / (decaySec * RATE));
  let e = amp;
  for (let i = 0; i < n; i++, e *= k) buf[at + i] += Math.sin(w * i) * e;
}

/** Poisson-spaced event times (samples) at `perSecond` across n samples. */
function events(rnd, n, perSecond) {
  const out = [];
  for (let t = 0; ; ) {
    t += -Math.log(1 - rnd()) / perSecond;
    const at = Math.floor(t * RATE);
    if (at >= n) return out;
    out.push(at);
  }
}

// ---- the sounds ----

function rainChannel(rnd, n) {
  const hiss = filt(filt(pink(n, rnd), "highpass", 450), "lowpass", 7000);
  const sway = drift(rnd, 0.04, 0.2);
  for (let i = 0; i < n; i++) hiss[i] *= 0.85 + 0.15 * sway(i / RATE);
  const drops = new Float32Array(n);
  for (const at of events(rnd, n, 38)) ping(drops, at, 1600 + rnd() * 4200, 0.002 + rnd() * 0.006, 0.15 + 0.85 * rnd() ** 2);
  return mix(hiss, drops, 0.35);
}

function windChannel(rnd, n) {
  const src = pink(n, rnd), out = new Float32Array(n), bp = new Biquad();
  const pitch = drift(rnd, 0.03, 0.15), gust = drift(rnd, 0.02, 0.12);
  for (let i = 0; i < n; i++) {
    if (i % 64 === 0) bp.set("bandpass", 420 + 260 * pitch(i / RATE), 0.9);
    const g = 0.55 + 0.45 * gust(i / RATE);
    out[i] = bp.step(src[i]) * g * g;
  }
  return out;
}

/** Waves: swells whose periods add up to the loop length, each a rush of filtered noise and a softer wash back. */
function wavesChannel(rnd, n, periods) {
  const body = mix(brown(n, rnd), pink(n, rnd), 0.6), out = new Float32Array(n), lp = new Biquad();
  let start = 0;
  for (const p of periods) {
    const len = secs(p), rise = 0.38 + rnd() * 0.08, strength = 0.75 + rnd() * 0.25;
    for (let i = 0; i < len && start + i < n; i++) {
      const t = i / len;
      const env = t < rise ? Math.sin((t / rise) * Math.PI / 2) ** 2 : Math.exp(-(t - rise) * 4.2);
      const at = start + i;
      if (at % 64 === 0) lp.set("lowpass", 280 + 2600 * env * strength, 0.6);
      out[at] = lp.step(body[at]) * (0.12 + env * strength);
    }
    start += len;
  }
  return out;
}

function streamChannel(rnd, n) {
  const src = white(n, rnd), out = filt(brown(n, rnd), "lowpass", 260);
  for (let i = 0; i < n; i++) out[i] *= 0.6;
  for (let k = 0; k < 3; k++) {
    const bp = new Biquad();
    let f = 600 + rnd() * 1400, target = f, hold = 0;
    for (let i = 0; i < n; i++) {
      if (--hold <= 0) { target = 450 + rnd() * 2200; hold = secs(0.03 + rnd() * 0.12); }
      f += (target - f) * 0.0025;
      if (i % 32 === 0) bp.set("bandpass", f, 7 + k * 2);
      out[i] += bp.step(src[i]) * 0.9;
    }
  }
  return out;
}

function fireChannel(rnd, n) {
  const rumble = filt(brown(n, rnd), "lowpass", 190);
  const breath = drift(rnd, 0.05, 0.25);
  for (let i = 0; i < n; i++) rumble[i] *= 0.7 + 0.3 * breath(i / RATE);
  const hiss = filt(pink(n, rnd), "bandpass", 1800, 0.5);
  mix(rumble, hiss, 0.25);
  const pops = new Float32Array(n);
  for (const at of events(rnd, n, 7)) {
    const big = rnd() ** 3;
    ping(pops, at, 900 + rnd() * 2500, 0.0015 + big * 0.004, 0.2 + big * 1.2);
    if (rnd() < 0.3) for (let k = 1; k < 4; k++) ping(pops, Math.min(n - 1, at + secs(0.01 + rnd() * 0.05) * k), 1500 + rnd() * 3000, 0.001, 0.15);
  }
  return mix(rumble, filt(pops, "highpass", 500), 0.6);
}

function cricketsChannel(rnd, n, carrier) {
  const out = filt(pink(n, rnd), "lowpass", 700);
  for (let i = 0; i < n; i++) out[i] *= 0.08;
  const w = (2 * Math.PI * carrier) / RATE;
  for (let t = rnd() * 0.5; ; ) {
    const at = secs(t);
    if (at >= n) break;
    const pulses = 3 + Math.floor(rnd() * 2);
    for (let p = 0; p < pulses; p++) {
      const s = at + secs(p * 0.034), len = secs(0.017);
      for (let i = 0; i < len && s + i < n; i++) out[s + i] += Math.sin(w * i) * Math.sin((Math.PI * i) / len) * 0.5;
    }
    t += 0.52 + rnd() * 0.18;
  }
  return out;
}

function clockLoop(rnd) {
  // Exactly two seconds: tick at 0.25 s, tock at 1.25 s. Already seamless.
  const n = secs(2), out = filt(pink(n, rnd), "lowpass", 400);
  for (let i = 0; i < n; i++) out[i] *= 0.015;
  for (const [at, f] of [[secs(0.25), 3100], [secs(1.25), 2350]]) {
    const burst = filt(white(secs(0.02), rnd), "bandpass", f, 3);
    for (let i = 0; i < burst.length; i++) out[at + i] += burst[i] * Math.exp(-i / (0.0025 * RATE)) * 2.2;
    ping(out, at, f * 0.42, 0.006, 0.35);
  }
  return out;
}

/** A purr: low noise pulsed at ~25 Hz, in and out breaths. Two breaths make the loop. */
function purrChannel(rnd, n) {
  const src = filt(brown(n, rnd), "lowpass", 420), out = new Float32Array(n);
  const half = n / 2;
  for (let i = 0; i < n; i++) {
    const b = (i % half) / half;            // 0..1 through one breath
    const inhale = b < 0.42, t = inhale ? b / 0.42 : (b - 0.47) / 0.5;
    const env = inhale ? Math.sin(Math.PI * t) ** 0.6 * 0.75 : t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 0.6 : 0;
    const rate = inhale ? 27 : 23;
    const pulse = (0.5 + 0.5 * Math.sin((2 * Math.PI * rate * i) / RATE)) ** 3;
    out[i] = src[i] * env * (0.25 + pulse);
  }
  return out;
}

/** Rain on a tin roof: brighter, ringing drops and a few heavier plinks off the gutter. */
function tinChannel(rnd, n) {
  const hiss = filt(filt(pink(n, rnd), "highpass", 900), "lowpass", 9000);
  for (let i = 0; i < n; i++) hiss[i] *= 0.6;
  const drops = new Float32Array(n);
  for (const at of events(rnd, n, 60)) {
    const f = 2300 + rnd() * 5200, a = 0.1 + 0.6 * rnd() ** 2;
    ping(drops, at, f, 0.006 + rnd() * 0.02, a);
    if (rnd() < 0.35) ping(drops, at, f * 1.53, 0.004 + rnd() * 0.01, a * 0.5);   // the sheet's second mode
  }
  for (const at of events(rnd, n, 1.6)) ping(drops, at, 420 + rnd() * 380, 0.03 + rnd() * 0.04, 0.35);
  return mix(hiss, drops, 0.42);
}

/**
 * Café murmur: a handful of voices across the room. Each is a buzzing source at its own pitch (with intonation),
 * shaped into syllables by two formant filters that jump every syllable, in phrases with pauses; then distance
 * (a low-pass) and a few room reflections turn the words into murmur.
 */
function murmurChannel(rnd, n) {
  const out = new Float32Array(n);
  for (let v = 0; v < 6; v++) {
    const noise = white(n, rnd), f1 = new Biquad(), f2 = new Biquad(), tone = drift(rnd, 0.3, 1.2);
    const base = 95 + rnd() * 140, scale = base > 160 ? 1.18 : 1, near = 0.25 + rnd() * 0.75;
    let phase = 0, syl = 0, sylLen = 1, talking = rnd() < 0.6, phrase = secs(0.5 + rnd() * 3), env = 0;
    for (let i = 0; i < n; i++) {
      if (--phrase <= 0) { talking = !talking; phrase = secs(talking ? 1.2 + rnd() * 3.5 : 0.7 + rnd() * 2.8); }
      if (--syl <= 0) {
        sylLen = syl = secs(0.11 + rnd() * 0.17);
        f1.set("bandpass", (300 + rnd() * 520) * scale, 4);
        f2.set("bandpass", (900 + rnd() * 1500) * scale, 6);
      }
      const shape = talking ? Math.sin(Math.PI * (1 - syl / sylLen)) ** 0.8 : 0;
      env += (shape - env) * 0.006;
      phase = (phase + (base * (1 + 0.12 * tone(i / RATE))) / RATE) % 1;
      const src = (2 * phase - 1) * 0.55 + noise[i] * 0.45;
      out[i] += (f1.step(src) + 0.55 * f2.step(src)) * env * near;
    }
  }
  const room = filt(out, "lowpass", 2600, 0.6), wet = room.slice();
  for (const [ms, g] of [[23, 0.5], [41, 0.38], [67, 0.28], [97, 0.18]]) {
    const d = secs(ms / 1000);
    for (let i = d; i < n; i++) wet[i] += room[i - d] * g;
  }
  return mix(wet, filt(pink(n, rnd), "lowpass", 500), 0.02);
}

/** Cups and spoons: a china clink now and then, a spoon going round a cup, a saucer set down. */
function cupsChannel(rnd, n) {
  const out = filt(pink(n, rnd), "lowpass", 600);
  for (let i = 0; i < n; i++) out[i] *= 0.01;
  for (const at of events(rnd, n, 0.45)) {
    const kind = rnd(), near = 0.3 + rnd() * 0.7;
    if (kind < 0.5) {                                  // clink: two china partials
      const f = 2600 + rnd() * 1800;
      ping(out, at, f, 0.012 + rnd() * 0.02, 0.5 * near);
      ping(out, at, f * 2.32, 0.006, 0.25 * near);
      if (rnd() < 0.5) ping(out, Math.min(n - 1, at + secs(0.09 + rnd() * 0.1)), f * 1.04, 0.01, 0.3 * near);
    } else if (kind < 0.8) {                           // a spoon stirring: quick soft taps
      const f = 3300 + rnd() * 900, taps = 4 + Math.floor(rnd() * 5);
      for (let k = 0; k < taps; k++) ping(out, Math.min(n - 1, at + secs(k * (0.14 + rnd() * 0.04))), f * (1 + (rnd() - 0.5) * 0.04), 0.004, 0.22 * near);
    } else {                                           // a saucer set down: a low knock and a ring
      ping(out, at, 210 + rnd() * 90, 0.02, 0.6 * near);
      ping(out, at, 1900 + rnd() * 600, 0.03, 0.2 * near);
    }
  }
  return out;
}

/** A kettle on a low simmer: a soft roar, and bubbles that pop with a quick rise in pitch. */
function simmerChannel(rnd, n) {
  const roar = filt(filt(pink(n, rnd), "bandpass", 700, 0.5), "lowpass", 2400), slow = drift(rnd, 0.05, 0.2);
  for (let i = 0; i < n; i++) roar[i] *= 0.45 * (0.8 + 0.2 * slow(i / RATE));
  for (const at of events(rnd, n, 26)) {
    const f0 = 350 + rnd() * 900, len = secs(0.006 + rnd() * 0.012), a = 0.1 + 0.4 * rnd() ** 2;
    let ph = 0;
    for (let i = 0; i < len * 3 && at + i < n; i++) {
      ph += (2 * Math.PI * f0 * (1 + (i / len) * 0.6)) / RATE;
      roar[at + i] += Math.sin(ph) * a * Math.exp(-i / len);
    }
  }
  return roar;
}

/** Pages: a quiet room and, every few seconds, a page turned: a papery swish with a small crinkle at the end. */
function pagesChannel(rnd, n) {
  const out = filt(pink(n, rnd), "lowpass", 400);
  for (let i = 0; i < n; i++) out[i] *= 0.012;
  for (let t = 1 + rnd() * 2; ; t += 4 + rnd() * 6) {
    const at = secs(t), len = secs(0.35 + rnd() * 0.3);
    if (at + len + secs(0.2) >= n) break;
    const swish = filt(filt(white(len, rnd), "bandpass", 2600 + rnd() * 1600, 0.7), "highpass", 900);
    for (let i = 0; i < len; i++) { const x = i / len; out[at + i] += swish[i] * Math.sin(Math.PI * x) ** 1.5 * (0.6 + 0.4 * x) * 0.9; }
    for (let k = 0; k < 6; k++) {
      const c = at + Math.floor(len * (0.7 + rnd() * 0.4)), cl = secs(0.004);
      for (let i = 0; i < cl && c + i < n; i++) out[c + i] += (rnd() * 2 - 1) * 0.25 * Math.exp(-i / (cl / 3));
    }
  }
  return out;
}

/** Typing: bursts of keys at a steady, human pace, a heavier space bar now and then, and pauses to think. */
function typingChannel(rnd, n) {
  const out = filt(pink(n, rnd), "lowpass", 400);
  for (let i = 0; i < n; i++) out[i] *= 0.01;
  const key = (at, big) => {
    const len = secs(0.012), body = filt(white(len, rnd), "bandpass", big ? 1500 : 2400 + rnd() * 1400, 1.6);
    for (let i = 0; i < len && at + i < n; i++) out[at + i] += body[i] * Math.exp(-i / (len / 4)) * (big ? 0.7 : 0.45 + rnd() * 0.25);
    ping(out, at, big ? 140 : 210 + rnd() * 60, 0.008, big ? 0.35 : 0.18);
    // the key coming back up
    const up = at + secs(0.06 + rnd() * 0.03);
    if (up < n) ping(out, up, 3200 + rnd() * 800, 0.002, 0.08);
  };
  for (let t = 0.5 + rnd(); t < n / RATE - 0.5; ) {
    const burst = 1.5 + rnd() * 4;
    for (let s = 0; s < burst; s += 0.09 + rnd() * 0.12) key(secs(t + s), rnd() < 0.12);
    t += burst + 1 + rnd() * 3.5;
  }
  return out;
}

/** A desk fan: air (soft noise, gently pulsing with the blades) and a faint motor hum. */
function fanChannel(rnd, n) {
  const air = filt(filt(pink(n, rnd), "lowpass", 1400), "highpass", 80), w = (2 * Math.PI) / RATE;
  for (let i = 0; i < n; i++) {
    const blade = 0.9 + 0.1 * Math.sin(w * 12.5 * i);
    air[i] = air[i] * blade * 0.9 + (Math.sin(w * 100 * i) * 0.6 + Math.sin(w * 200 * i) * 0.25 + Math.sin(w * 300 * i) * 0.1) * 0.012;
  }
  return air;
}

/** Dawn birds: a few singers, each with its own song (a run of chirps that sweep up, down or warble), far and near. */
function birdsChannel(rnd, n) {
  const out = filt(filt(pink(n, rnd), "highpass", 300), "lowpass", 2000);
  for (let i = 0; i < n; i++) out[i] *= 0.025;
  const singers = Array.from({ length: 4 }, () => ({
    f: 2200 + rnd() * 2600, sweep: (rnd() - 0.4) * 1.2, notes: 2 + Math.floor(rnd() * 5), gap: 0.06 + rnd() * 0.1,
    len: 0.04 + rnd() * 0.08, warble: rnd() < 0.4 ? 30 + rnd() * 40 : 0, near: 0.25 + rnd() * 0.75, every: 2 + rnd() * 5,
  }));
  for (const b of singers) {
    for (let t = rnd() * b.every; t < n / RATE - 1.2; t += b.every * (0.6 + rnd() * 0.8)) {
      for (let k = 0; k < b.notes; k++) {
        const at = secs(t + k * (b.len + b.gap)), len = secs(b.len * (0.8 + rnd() * 0.4)), f0 = b.f * (1 + (rnd() - 0.5) * 0.08);
        let ph = 0;
        for (let i = 0; i < len && at + i < n; i++) {
          const x = i / len, f = f0 * (1 + b.sweep * (x - 0.5)) * (1 + (b.warble ? 0.05 * Math.sin((2 * Math.PI * b.warble * i) / RATE) : 0));
          ph += (2 * Math.PI * f) / RATE;
          out[at + i] += Math.sin(ph) * Math.sin(Math.PI * x) ** 2 * 0.3 * b.near;
        }
      }
    }
  }
  return out;
}

/** Stereo loops. Each recipe gets its own seed; left and right differ so the sound has width. */
export const LOOPS = {
  rain: { seconds: 12, rms: 0.12, render: (rnd, n) => [rainChannel(rnd, n), rainChannel(rnd, n)] },
  wind: { seconds: 18, rms: 0.11, render: (rnd, n) => [windChannel(rnd, n), windChannel(rnd, n)] },
  waves: { seconds: 24, rms: 0.12, fade: 0.05, render: (rnd, n) => { const p = [7.4, 8.6, 8]; return [wavesChannel(rnd, n, p), wavesChannel(rnd, n, p)]; } },
  stream: { seconds: 12, rms: 0.1, render: (rnd, n) => [streamChannel(rnd, n), streamChannel(rnd, n)] },
  fire: { seconds: 16, rms: 0.11, render: (rnd, n) => { const a = fireChannel(rnd, n); return [a, mix(a.slice(), fireChannel(rnd, n), 0.6)]; } },
  crickets: { seconds: 10, rms: 0.05, render: (rnd, n) => [cricketsChannel(rnd, n, 4400), cricketsChannel(rnd, n, 4850)] },
  clock: { seconds: 2, rms: 0.035, fade: 0, render: (rnd) => { const a = clockLoop(rnd); return [a, a.slice()]; } },
  purr: { seconds: 6.4, rms: 0.12, fade: 0, render: (rnd, n) => { const a = purrChannel(rnd, n); return [a, a.slice()]; } },
  brown: { seconds: 10, rms: 0.14, render: (rnd, n) => [filt(brown(n, rnd), "highpass", 25), filt(brown(n, rnd), "highpass", 25)] },
  tin: { seconds: 12, rms: 0.11, render: (rnd, n) => [tinChannel(rnd, n), tinChannel(rnd, n)] },
  murmur: { seconds: 16, rms: 0.09, render: (rnd, n) => { const a = murmurChannel(rnd, n), b = murmurChannel(rnd, n); return [mix(a.slice(), b, 0.35), mix(b, a, 0.35)]; } },
  cups: { seconds: 30, rms: 0.014, render: (rnd, n) => [cupsChannel(rnd, n), cupsChannel(rnd, n)] },
  simmer: { seconds: 12, rms: 0.08, render: (rnd, n) => [simmerChannel(rnd, n), simmerChannel(rnd, n)] },
  pages: { seconds: 30, rms: 0.03, render: (rnd, n) => { const a = pagesChannel(rnd, n); return [a, mix(a.slice(), filt(pink(n, rnd), "lowpass", 400), 0.01)]; } },
  typing: { seconds: 24, rms: 0.04, render: (rnd, n) => { const a = typingChannel(rnd, n); return [a, a.slice()]; } },
  fan: { seconds: 8, rms: 0.08, render: (rnd, n) => [fanChannel(rnd, n), fanChannel(rnd, n)] },
  birds: { seconds: 30, rms: 0.05, render: (rnd, n) => [birdsChannel(rnd, n), birdsChannel(rnd, n)] },
};

/** Renders one loop: { l, r } of exactly seconds × RATE samples, seamless end to start. */
export function renderLoop(id, seed = 1) {
  const spec = LOOPS[id];
  if (!spec) throw new Error(`no loop called ${id}`);
  const n = secs(spec.seconds), fade = secs(spec.fade ?? 1.5);
  const [l, r] = spec.render(rng(seed), n + fade);
  return level(loopify(l, n, fade), loopify(r, n, fade), spec.rms);
}

/** Distant thunder: a few overlapping rumbles of brown noise, the filter closing as it rolls away. */
export function renderThunder(seed = 1) {
  const rnd = rng(seed), n = secs(8);
  const make = () => {
    const src = brown(n, rnd), out = new Float32Array(n), lp = new Biquad();
    const bumps = [0, 1, 2, 3].map((k) => ({ at: k === 0 ? 0.1 : 0.3 + rnd() * 2.5, a: k === 0 ? 1 : 0.4 + rnd() * 0.6, d: 0.8 + rnd() * 2.2 }));
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      let env = 0;
      for (const b of bumps) if (t > b.at) env += b.a * (1 - Math.exp(-(t - b.at) / 0.15)) * Math.exp(-(t - b.at) / b.d);
      if (i % 64 === 0) lp.set("lowpass", 120 + 500 * Math.exp(-t / 1.8), 0.7);
      out[i] = lp.step(src[i]) * env;
    }
    for (let i = n - secs(0.5); i < n; i++) out[i] *= (n - 1 - i) / secs(0.5);
    return out;
  };
  const { l, r } = level(make(), make(), 0.16);
  return { l, r };
}

/** Pentatonic notes the chimes are tuned to (Hz): D major pentatonic, octaves 5 and 6. */
export const CHIME_NOTES = [587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98];

/** One wind-chime strike: a metal tube's inharmonic partials, each dying away at its own rate. */
export function renderChime(note, seed = 1) {
  const rnd = rng(seed), n = secs(4.5), l = new Float32Array(n), r = new Float32Array(n);
  const partials = [[1, 1, 2.6], [2.76, 0.5, 1.3], [5.4, 0.28, 0.7], [8.93, 0.14, 0.35]];
  for (const [ratio, amp, decay] of partials) {
    const f = note * ratio * (1 + (rnd() - 0.5) * 0.004);
    if (f > RATE * 0.45) continue;
    ping(l, 0, f, decay / 6, amp * 0.3);
    ping(r, secs(0.004), f * 1.001, decay / 6, amp * 0.3);
  }
  for (let i = 0; i < secs(0.002); i++) { const k = i / secs(0.002); l[i] *= k; r[i] *= k; }
  return { l, r };
}

// ---- the mixer ----

/** Every sound in the café, in the menu board's four groups. `kind` loop = plays continuously; events = strikes. */
export const SOUNDS = [
  { id: "rain", label: "Rain on the glass", group: "Rain", kind: "loop", hint: "Steady rain, and drops on the window" },
  { id: "tin", label: "Rain on a tin roof", group: "Rain", kind: "loop", hint: "Brighter, ringing drops overhead" },
  { id: "thunder", label: "Distant thunder", group: "Rain", kind: "events", hint: "Rumbles now and then" },
  { id: "wind", label: "Wind", group: "Rain", kind: "loop", hint: "Gusts round the building" },
  { id: "murmur", label: "Café murmur", group: "Café", kind: "loop", hint: "Quiet talk across the room" },
  { id: "cups", label: "Cups and spoons", group: "Café", kind: "loop", hint: "Clinks, stirring, a saucer set down" },
  { id: "simmer", label: "Kettle simmering", group: "Café", kind: "loop", hint: "Soft roar and bubbles" },
  { id: "pages", label: "Pages turning", group: "Café", kind: "loop", hint: "Someone reading nearby" },
  { id: "typing", label: "Typing", group: "Café", kind: "loop", hint: "Keys, in bursts" },
  { id: "clock", label: "Clock", group: "Café", kind: "loop", hint: "Tick, tock" },
  { id: "fire", label: "Fireplace", group: "Cosy", kind: "loop", hint: "Low rumble and crackles" },
  { id: "purr", label: "Cat purring", group: "Cosy", kind: "loop", hint: "The café cat, asleep on the sill" },
  { id: "fan", label: "Fan hum", group: "Cosy", kind: "loop", hint: "Air and a faint motor" },
  { id: "brown", label: "Brown noise", group: "Cosy", kind: "loop", hint: "Deep and soft, for focus" },
  { id: "stream", label: "A little stream", group: "Outside", kind: "loop", hint: "Water over stones" },
  { id: "waves", label: "Waves on the shore", group: "Outside", kind: "loop", hint: "Slow swells on a beach" },
  { id: "birds", label: "Dawn birds", group: "Outside", kind: "loop", hint: "A few singers, near and far" },
  { id: "crickets", label: "Night crickets", group: "Outside", kind: "loop", hint: "A summer night" },
  { id: "chimes", label: "Wind chimes", group: "Outside", kind: "events", hint: "Now and then, in a breeze" },
];

export const SOUND_IDS = SOUNDS.map((s) => s.id);
export const GROUPS = [...new Set(SOUNDS.map((s) => s.group))];

/** The specials board: each sets the sounds, and the view and time of day that go with them. */
export const PRESETS = [
  { id: "rainy-study", name: "Rainy study", view: "street", time: "night", mix: { rain: 0.65, murmur: 0.25, pages: 0.35, clock: 0.3 } },
  { id: "espresso", name: "Late espresso", view: "canal", time: "night", mix: { rain: 0.45, murmur: 0.5, cups: 0.45, simmer: 0.3 } },
  { id: "fireside", name: "Fireside reading", view: "snow", time: "night", mix: { fire: 0.7, wind: 0.4, pages: 0.3, purr: 0.3 } },
  { id: "seaside", name: "Seaside night", view: "shore", time: "night", mix: { waves: 0.7, crickets: 0.35, wind: 0.2, chimes: 0.25 } },
  { id: "forest-morning", name: "Forest morning", view: "pines", time: "morning", mix: { birds: 0.6, stream: 0.5, wind: 0.2 } },
  { id: "tin-roof", name: "Storm on the roof", view: "meadow", time: "dusk", mix: { tin: 0.6, thunder: 0.45, wind: 0.35, fire: 0.3 } },
  { id: "deep-focus", name: "Deep focus", view: "lake", time: "day", mix: { brown: 0.55, rain: 0.3, typing: 0.25 } },
  { id: "summer-porch", name: "Summer porch", view: "meadow", time: "night", mix: { crickets: 0.6, chimes: 0.3, fan: 0.35 } },
];

/** Knob position 0..1 → gain. Squared, so the bottom of the knob is fine-grained and quiet. */
export const gainOf = (v) => Math.max(0, Math.min(1, v)) ** 2;

/** A full mix (every id, 0..1) from a partial one. */
export function fullMix(partial = {}) {
  const out = {};
  for (const id of SOUND_IDS) out[id] = clamp01(partial[id] ?? 0);
  return out;
}

const clamp01 = (v) => (Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : 0);

/** "rain=70,clock=35": the sounds that are up, in percent. For links and saved mixes. */
export function encodeMix(m) {
  return SOUND_IDS.filter((id) => (m[id] ?? 0) > 0.005).map((id) => `${id}=${Math.round(m[id] * 100)}`).join(",");
}

export function decodeMix(text) {
  const out = fullMix();
  for (const part of String(text || "").split(",")) {
    const [id, pct] = part.split("=");
    if (SOUND_IDS.includes(id?.trim())) out[id.trim()] = clamp01(Number(pct) / 100);
  }
  return out;
}

/** The mix's name if it matches a preset (within a percent per sound), else "". */
export function presetName(m) {
  const want = encodeMix(m);
  return PRESETS.find((p) => encodeMix(fullMix(p.mix)) === want)?.name ?? "";
}

/** Sleep timer: full volume, then a gentle fall to silence over the last `fade` seconds. total = 0: no timer. */
export function sleepGain(elapsed, total, fade = 90) {
  if (!total) return 1;
  const f = Math.min(fade, total);
  if (elapsed >= total) return 0;
  if (elapsed <= total - f) return 1;
  return 0.5 + 0.5 * Math.cos((Math.PI * (elapsed - (total - f))) / f);
}

/** Seconds until the next strike of an events sound: rarer when quiet, never machine-regular. */
export function nextEventIn(rnd, id, v) {
  const mean = id === "thunder" ? 38 : 5.5;
  const k = 0.35 + clamp01(v);
  return Math.max(id === "thunder" ? 9 : 0.8, (-Math.log(1 - rnd()) * mean) / k);
}

/** How a strike of wind chimes sounds: 1–3 notes close together. */
export function chimeCluster(rnd) {
  const count = 1 + Math.floor(rnd() * 3);
  return Array.from({ length: count }, (_, i) => ({ note: Math.floor(rnd() * CHIME_NOTES.length), delay: i === 0 ? 0 : 0.12 + rnd() * 0.5 * i, gain: 0.5 + rnd() * 0.5 }));
}
