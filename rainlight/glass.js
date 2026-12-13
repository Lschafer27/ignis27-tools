// Rain on the glass, drawn over whatever scene is up: beads that sit on the pane and now and then slide down, and a
// few thin streaks of rain beyond it when it's heavy. Slow and soft on purpose (nothing flashes); Still freezes it.

const TAU = Math.PI * 2;

export class Glass {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.level = 0;          // 0 off, 1 light, 2 heavy
    this.shown = 0;          // eases towards level so turning it on fades in
    this.still = false;
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    // beads: x, y, size, slide speed (most sit still), phase
    this.beads = Array.from({ length: 340 }, () => [r(), r(), 0.6 + r() * r() * 3.2, r() < 0.12 ? 0.004 + r() * 0.012 : 0, r() * TAU]);
    this.rain = Array.from({ length: 160 }, () => [r(), r(), 0.6 + r() * 0.8]);
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1), { clientWidth: w, clientHeight: h } = this.canvas;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
  }

  frame(t, dt) {
    const { g, canvas } = this, W = canvas.width, H = canvas.height;
    this.shown += (this.level - this.shown) * Math.min(1, dt * 1.5);
    g.clearRect(0, 0, W, H);
    if (this.shown < 0.02) return;
    const amount = this.shown / 2, tt = this.still ? 0 : t;
    // rain beyond the glass: faint, long and slanting a touch
    if (amount > 0.35) {
      const n = Math.round(this.rain.length * (amount - 0.35) / 0.65);
      g.strokeStyle = `rgba(210,220,240,${0.1 + 0.1 * amount})`;
      g.lineWidth = Math.max(1, W / 1600);
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const [x, y0, s] = this.rain[i], y = ((y0 + tt * 0.55 * s) % 1.15) - 0.1, len = 0.05 * s;
        g.moveTo((x + y * 0.06) * W, y * H); g.lineTo((x + (y + len) * 0.06) * W, (y + len) * H);
      }
      g.stroke();
    }
    // beads on the pane
    const m = Math.round(this.beads.length * amount), unit = Math.max(W, H) / 1400;
    for (let i = 0; i < m; i++) {
      const [x, y0, size, speed, p] = this.beads[i];
      const y = speed ? (y0 + tt * speed) % 1.05 : y0, r = size * unit * 1.6, px = x * W + (speed ? Math.sin(tt * 0.3 + p) * unit * 3 : 0), py = y * H;
      if (speed) {   // a slider leaves a thin wet trail
        const trail = g.createLinearGradient(px, py - r * 14, px, py);
        trail.addColorStop(0, "rgba(220,230,250,0)"); trail.addColorStop(1, "rgba(220,230,250,.14)");
        g.fillStyle = trail; g.fillRect(px - r * 0.3, py - r * 14, r * 0.6, r * 14);
      }
      const bead = g.createRadialGradient(px - r * 0.3, py - r * 0.35, r * 0.1, px, py, r);
      bead.addColorStop(0, "rgba(255,255,255,.55)"); bead.addColorStop(0.6, "rgba(200,212,235,.2)"); bead.addColorStop(1, "rgba(20,24,36,.22)");
      g.fillStyle = bead; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill();
    }
  }
}
