// Rainlight's tape deck (it began as Night Tape): plays a composed track live through Web Audio. Little synths
// (electric piano, bass, kalimba / flute, a soft drum kit) feed a "tape": gentle wobble, warm saturation, a tone
// filter, room reverb and a pump on every kick, with tape hiss and record dust underneath. It shares the café's
// AudioContext, so pausing the music never stops the rain. Notes are scheduled a moment ahead (a look-ahead
// scheduler), so timing stays tight even when the page is busy. MIT licence.
import { compose, beatTime, midiToHz } from "./music.js";
import { pink, white, rng, Biquad } from "./ambience.js";

const AHEAD = 0.3;          // seconds of notes scheduled ahead
const TICK_MS = 60;

export class Deck {
  /** onEnd() when a track finishes (the page moves to the next tape). */
  constructor({ onEnd = () => {} } = {}) {
    this.onEnd = onEnd;
    this.ctx = null;
    this.track = null;
    this.playing = false;
    this.settings = { tempo: 0, warmth: 0.55, wobble: 0.4, hiss: 0.35, volume: 0.7 };
    this.paused = { beat: 0 };
  }

  /** Joins the café's audio: ctx and the node to play into. Call once, from a click (browsers need one). */
  attach(ctx, dest) {
    if (this.ctx) return;
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.connect(dest);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.out.connect(this.analyser);

    // The tape: wobble (a modulated delay) → saturation → tone → out.
    this.tapeIn = ctx.createGain();
    this.wow = ctx.createDelay(0.05);
    this.wow.delayTime.value = 0.012;
    this.wowLfo = ctx.createOscillator(); this.wowLfo.frequency.value = 0.47;
    this.wowDepth = ctx.createGain();
    this.flutter = ctx.createOscillator(); this.flutter.frequency.value = 6.3;
    this.flutterDepth = ctx.createGain();
    this.wowLfo.connect(this.wowDepth).connect(this.wow.delayTime);
    this.flutter.connect(this.flutterDepth).connect(this.wow.delayTime);
    this.wowLfo.start(); this.flutter.start();
    this.shaper = ctx.createWaveShaper();
    this.shaper.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 1.6) / Math.tanh(1.6));
    this.tone = ctx.createBiquadFilter(); this.tone.type = "lowpass"; this.tone.Q.value = 0.5;
    this.tapeIn.connect(this.wow).connect(this.shaper).connect(this.tone).connect(this.out);

    // A small room for the keys and lead.
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.4);
    this.reverbSend = ctx.createGain(); this.reverbSend.gain.value = 0.28;
    this.reverbSend.connect(this.reverb).connect(this.tapeIn);

    // The bed under the music: hiss and dust, only while the tape turns.
    this.hissGain = ctx.createGain();
    this.hissGain.gain.value = 0;
    this.hissGain.connect(this.out);
    this.loop(this.hissBuffer(), this.hissGain);

    this.noise = this.buffer(white(this.ctx.sampleRate, rng(5)));
    this.apply();
  }

  buffer(l, r = l) {
    const b = this.ctx.createBuffer(2, l.length, this.ctx.sampleRate);
    b.copyToChannel(l, 0); b.copyToChannel(r, 1);
    return b;
  }

  loop(buffer, dest) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer; s.loop = true; s.connect(dest); s.start();
    return s;
  }

  impulse(seconds) {
    const n = Math.round(seconds * this.ctx.sampleRate), r = rng(11);
    const ch = [0, 1].map(() => Float32Array.from({ length: n }, (_, i) => (r() * 2 - 1) * Math.exp(-i / (n * 0.22)) * (i < 300 ? i / 300 : 1)));
    return this.buffer(ch[0], ch[1]);
  }

  /** Tape hiss (soft, high) with record dust: rare small pops. 6 s, loops. */
  hissBuffer() {
    const sr = this.ctx.sampleRate, n = sr * 6, r = rng(23);
    const mk = () => {
      const h = new Biquad(), buf = pink(n, r);
      // the Biquad works at the ambience's 32 kHz rate; close enough for a hiss colour
      h.set("highpass", 2600 * (32000 / sr));
      for (let i = 0; i < n; i++) buf[i] = h.step(buf[i]) * 0.35;
      for (let k = 0; k < 14; k++) {
        const at = Math.floor(r() * (n - 200)), a = 0.15 + r() ** 3 * 0.6;
        for (let i = 0; i < 60; i++) buf[at + i] += (r() * 2 - 1) * a * Math.exp(-i / 9);
      }
      return buf;
    };
    return this.buffer(mk(), mk());
  }

  set(name, v) { this.settings[name] = v; this.apply(name); }

  apply(name) {
    if (!this.ctx) return;
    const s = this.settings, now = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(s.volume ** 2, now, 0.05);
    this.tone.frequency.setTargetAtTime(2000 * 6 ** (1 - s.warmth), now, 0.08);   // warmer = darker
    this.wowDepth.gain.setTargetAtTime(0.0025 * s.wobble, now, 0.1);
    this.flutterDepth.gain.setTargetAtTime(0.00022 * s.wobble, now, 0.1);
    this.hissGain.gain.setTargetAtTime(this.playing ? 0.5 * s.hiss ** 2 : 0, now, 0.1);
    if (name === "tempo" && this.track && this.playing) this.reanchor();
  }

  get bpm() { return this.track ? this.track.bpm + this.settings.tempo : 80; }

  /** Loads a tape and starts it from the top. */
  load(seed) {
    this.track = compose(seed);
    this.paused = { beat: 0 };
    if (this.bus) {
      const old = this.bus;
      old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      setTimeout(() => old.disconnect(), 600);
    }
    // Per-track buses, so skipping can fade everything already scheduled.
    this.bus = this.ctx.createGain();
    this.bus.connect(this.tapeIn);
    this.duck = this.ctx.createGain();
    this.duck.connect(this.bus);
    this.duck.connect(this.reverbSend);
    this.drums = this.ctx.createBiquadFilter(); this.drums.type = "lowpass"; this.drums.frequency.value = 5200;
    this.drums.connect(this.bus);
    this.next = 0;
    this.anchor = { time: this.ctx.currentTime + 0.15, beat: 0 };
    return this.track;
  }

  play() {
    if (!this.ctx || !this.track) return;
    // Carry on from where it was paused: re-anchor the clock and skip notes already played.
    const beat = this.paused.beat;
    this.anchor = { time: this.ctx.currentTime + 0.08, beat };
    this.next = this.track.notes.findIndex((n) => n.t >= beat - 1e-9);
    if (this.next < 0) this.next = this.track.notes.length;
    this.bus.gain.cancelScheduledValues(this.ctx.currentTime);
    this.bus.gain.setTargetAtTime(1, this.ctx.currentTime, 0.03);
    this.playing = true;
    this.apply();
    if (!this.timer) this.timer = setInterval(() => this.schedule(), TICK_MS);
    this.schedule();
  }

  /** Stops the music only (the café's other sounds go on): notes already queued fade out quickly. */
  pause() {
    if (!this.playing) return;
    this.paused = { beat: this.position().beat };
    this.playing = false;
    if (this.bus) this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    this.apply();
  }

  /** Where the tape is, in beats and seconds. */
  position() {
    if (!this.track || !this.ctx) return { beat: 0, seconds: 0 };
    if (!this.playing) return { beat: this.paused.beat, seconds: beatTime(this.paused.beat, this.bpm, this.track.swing) };
    const { time, beat } = this.anchor;
    const t0 = beatTime(beat, this.bpm, this.track.swing);
    const sec = Math.max(0, this.ctx.currentTime - time);
    const beatNow = beat + (sec * this.bpm) / 60;
    return { beat: Math.min(this.track.beats, beatNow), seconds: t0 + sec };
  }

  /** When the tempo changes, keep the current beat where it is and carry on at the new speed. */
  reanchor() {
    const { beat } = this.position();
    this.anchor = { time: this.ctx.currentTime, beat };
  }

  timeOf(beat) {
    const sw = this.track.swing;
    return this.anchor.time + beatTime(beat, this.bpm, sw) - beatTime(this.anchor.beat, this.bpm, sw);
  }

  schedule() {
    if (!this.playing || !this.track) return;
    const horizon = this.ctx.currentTime + AHEAD, notes = this.track.notes;
    while (this.next < notes.length) {
      const n = notes[this.next], at = this.timeOf(n.t);
      if (at > horizon) break;
      this.next++;
      if (at < this.ctx.currentTime - 0.05) continue;     // fell behind (a sleeping tab): skip, don't pile up
      this.voice(n, Math.max(at, this.ctx.currentTime), (n.dur * 60) / this.bpm);
    }
    if (this.next >= notes.length && this.ctx.currentTime > this.timeOf(this.track.beats) + 1.5) {
      this.track = null;
      this.onEnd();
    }
  }

  env(g, at, peak, attack, decay, sustain, end, release) {
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    g.gain.setTargetAtTime(peak * sustain, at + attack, decay / 3);
    g.gain.setTargetAtTime(0, Math.max(at + attack, end), release / 4);
  }

  osc(type, freq, at, stop, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    o.connect(dest); o.start(at); o.stop(stop);
    return o;
  }

  voice(n, at, dur) {
    const ctx = this.ctx, end = at + dur;
    switch (n.part) {
      case "keys": {
        const f = midiToHz(n.midi), g = ctx.createGain(), lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 2400;
        g.connect(lp).connect(this.duck);
        this.env(g, at, 0.09 * n.vel, 0.008, 1.3, 0.35, end, 0.9);
        this.osc("sine", f, at, end + 1.2, g);
        this.osc("triangle", f, at, end + 1.2, g, 5);
        const tine = ctx.createGain();
        tine.connect(lp);
        this.env(tine, at, 0.03 * n.vel, 0.004, 0.25, 0, at + 0.3, 0.2);
        this.osc("sine", f * 3, at, at + 0.8, tine);
        break;
      }
      case "bass": {
        const f = midiToHz(n.midi), g = ctx.createGain(), lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 480;
        g.connect(lp).connect(this.duck);
        this.env(g, at, 0.32 * n.vel, 0.012, 0.6, 0.7, end, 0.12);
        this.osc("sine", f, at, end + 0.4, g);
        this.osc("triangle", f, at, end + 0.4, g, -4);
        break;
      }
      case "lead": {
        const f = midiToHz(n.midi), g = ctx.createGain(), lead = this.track.lead;
        g.connect(this.duck);
        if (lead === "kalimba") {
          this.env(g, at, 0.07 * n.vel, 0.003, 1.0, 0, end, 0.6);
          this.osc("sine", f, at, at + 2, g);
          const p = ctx.createGain(); p.connect(g);
          this.env(p, at, 0.35, 0.002, 0.08, 0, at + 0.1, 0.05);
          this.osc("sine", f * 6.3, at, at + 0.3, p);
        } else if (lead === "flute") {
          const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600;
          g.disconnect(); g.connect(lp).connect(this.duck);
          this.env(g, at, 0.055 * n.vel, 0.07, 0.5, 0.8, end, 0.25);
          const o = this.osc("triangle", f, at, end + 0.5, g);
          const vib = ctx.createOscillator(), depth = ctx.createGain();
          vib.frequency.value = 5; depth.gain.setValueAtTime(0, at); depth.gain.linearRampToValueAtTime(6, at + 0.35);
          vib.connect(depth).connect(o.detune); vib.start(at); vib.stop(end + 0.5);
        } else {
          this.env(g, at, 0.05 * n.vel, 0.006, 0.9, 0.3, end, 0.7);
          this.osc("sine", f, at, end + 1, g);
          this.osc("triangle", f, at, end + 1, g, -6);
        }
        break;
      }
      case "kick": {
        const g = ctx.createGain(), o = ctx.createOscillator();
        o.frequency.setValueAtTime(140, at);
        o.frequency.exponentialRampToValueAtTime(46, at + 0.12);
        o.connect(g).connect(this.drums); o.start(at); o.stop(at + 0.6);
        g.gain.setValueAtTime(0.75 * n.vel, at);
        g.gain.setTargetAtTime(0, at + 0.02, 0.11);
        // The pump: the music dips under each kick and swells back.
        this.duck.gain.setTargetAtTime(0.68, at, 0.01);
        this.duck.gain.setTargetAtTime(1, at + 0.07, 0.13);
        break;
      }
      case "snare": {
        const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
        src.buffer = this.noise; bp.type = "bandpass"; bp.frequency.value = 1900; bp.Q.value = 0.8;
        src.connect(bp).connect(g).connect(this.drums);
        g.gain.setValueAtTime(0.42 * n.vel, at); g.gain.setTargetAtTime(0, at + 0.01, 0.05);
        src.start(at, Math.random() * 0.5); src.stop(at + 0.35);
        const body = ctx.createGain();
        body.connect(this.drums);
        body.gain.setValueAtTime(0.18 * n.vel, at); body.gain.setTargetAtTime(0, at, 0.03);
        this.osc("triangle", 185, at, at + 0.2, body);
        break;
      }
      case "hat": {
        const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
        src.buffer = this.noise; hp.type = "highpass"; hp.frequency.value = 7200;
        src.connect(hp).connect(g).connect(this.drums);
        g.gain.setValueAtTime(0.12 * n.vel, at); g.gain.setTargetAtTime(0, at + 0.004, 0.014);
        src.start(at, Math.random() * 0.5); src.stop(at + 0.12);
        break;
      }
    }
  }

  /** 0..1 loudness for the VU needle. */
  level() {
    if (!this.analyser) return 0;
    const a = (this.levelBuf ??= new Float32Array(this.analyser.fftSize));
    this.analyser.getFloatTimeDomainData(a);
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * a[i];
    return Math.min(1, Math.sqrt(s / a.length) * 3);
  }
}
