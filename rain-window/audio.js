// Rain Window: plays the rendered sounds through Web Audio. Loops run continuously once a knob is first raised (a
// silent loop costs almost nothing); thunder and chimes are strikes scheduled at random. MIT licence.
import { RATE, SOUNDS, CHIME_NOTES, renderLoop, renderThunder, renderChime, gainOf, nextEventIn, chimeCluster, rng } from "./core.js";

const KIND = Object.fromEntries(SOUNDS.map((s) => [s.id, s.kind]));

export class Engine {
  /** onStrike(id) is called when thunder rolls or the chimes ring, so the window can show it. */
  constructor(onStrike = () => {}) {
    this.onStrike = onStrike;
    this.levels = {};
    this.ctx = null;
    this.channels = {};
    this.sources = {};
    this.timers = {};
    this.strikes = {};
    this.rnd = rng((Date.now() % 1e9) >>> 0);
    this.playing = false;
  }

  get started() { return !!this.ctx; }

  /** Must be called from a click or key press: browsers only allow sound after one. */
  start() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.sleepNode = this.ctx.createGain();
      this.master = this.ctx.createGain();
      this.sleepNode.connect(this.master).connect(this.ctx.destination);
      this.master.gain.value = this.volume ?? 0.8;
    }
    this.playing = true;
    void this.ctx.resume();
    for (const [id, v] of Object.entries(this.levels)) this.set(id, v);
  }

  pause() {
    this.playing = false;
    for (const id of Object.keys(this.timers)) { clearTimeout(this.timers[id]); delete this.timers[id]; }
    if (this.ctx) void this.ctx.suspend();
  }

  set(id, v) {
    this.levels[id] = v;
    if (!this.ctx || !this.playing) return;
    const ch = this.channel(id);
    ch.gain.setTargetAtTime(gainOf(v), this.ctx.currentTime, 0.18);
    if (v <= 0) return;
    if (KIND[id] === "loop") this.startLoop(id);
    else this.arm(id);
  }

  setVolume(v) {
    this.volume = gainOf(v);
    if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.1);
  }

  /** The sleep timer's fade (0..1), applied after every channel. */
  setSleep(g) {
    if (this.sleepNode) this.sleepNode.gain.setTargetAtTime(g, this.ctx.currentTime, 0.4);
  }

  channel(id) {
    if (!this.channels[id]) {
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.connect(this.sleepNode);
      this.channels[id] = g;
    }
    return this.channels[id];
  }

  buffer({ l, r }) {
    const b = this.ctx.createBuffer(2, l.length, RATE);
    b.copyToChannel(l, 0);
    b.copyToChannel(r, 1);
    return b;
  }

  startLoop(id) {
    if (this.sources[id]) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer(renderLoop(id, 1 + SOUNDS.findIndex((s) => s.id === id)));
    src.loop = true;
    src.connect(this.channel(id));
    src.start(0, this.rnd() * src.buffer.duration);   // a random way in, so two visits never start alike
    this.sources[id] = src;
  }

  arm(id) {
    if (this.timers[id]) return;
    const first = id === "thunder" ? 2.5 : 0.6;
    const tick = () => {
      const v = this.levels[id] ?? 0;
      if (v <= 0.001 || !this.playing) { delete this.timers[id]; return; }
      this.strike(id);
      this.timers[id] = setTimeout(tick, nextEventIn(this.rnd, id, v) * 1000);
    };
    this.timers[id] = setTimeout(tick, first * 1000);
  }

  strike(id) {
    const now = this.ctx.currentTime;
    if (id === "thunder") {
      this.strikes.thunder ??= [1, 2, 3].map((s) => this.buffer(renderThunder(s)));
      const src = this.ctx.createBufferSource();
      src.buffer = this.strikes.thunder[Math.floor(this.rnd() * 3)];
      src.playbackRate.value = 0.85 + this.rnd() * 0.25;
      src.connect(this.channel(id));
      src.start(now);
    } else {
      this.strikes.chimes ??= CHIME_NOTES.map((f, i) => this.buffer(renderChime(f, i + 1)));
      for (const n of chimeCluster(this.rnd)) {
        const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
        src.buffer = this.strikes.chimes[n.note];
        g.gain.value = n.gain;
        src.connect(g).connect(this.channel(id));
        src.start(now + n.delay);
      }
    }
    this.onStrike(id);
  }
}
