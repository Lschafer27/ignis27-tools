// Rainlight: the view through the café window. Eight places, each painted in code (no pictures to license), under a
// sky that follows your clock or a time you pick. The sounds show up outside too: rain and snow, clouds that glow
// with distant thunder, trees in the wind, fireflies with the crickets, birds at dawn, waves on the shore, the café
// cat on the rooftops, firelight on the glass. Nothing flashes or flickers: every change eases over a second or
// more, and "still" draws one frame with no motion at all. MIT licence.
import { rng } from "./ambience.js";

const lerp = (a, b, t) => a + (b - a) * t;
const mixRgb = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const TAU = Math.PI * 2;

// Sky colours (top, middle, horizon) by time of day.
const SKIES = {
  night: [[10, 14, 38], [22, 27, 66], [44, 46, 92]],
  dawn: [[52, 60, 120], [150, 120, 170], [246, 176, 140]],
  day: [[74, 136, 206], [128, 182, 230], [204, 226, 244]],
  dusk: [[42, 36, 92], [122, 76, 128], [238, 140, 104]],
};
const GREY = [[64, 70, 86], [92, 98, 112], [124, 128, 138]];

/** Where in the day we are: a blend of two skies, and how dark it is (0 day .. 1 night). */
export function skyAt(hour) {
  const keys = [[0, "night"], [5, "night"], [6.5, "dawn"], [8.5, "day"], [16.5, "day"], [18.5, "dusk"], [20.5, "night"], [24, "night"]];
  for (let i = 1; i < keys.length; i++) {
    const [h1, k1] = keys[i];
    const [h0, k0] = keys[i - 1];
    if (hour <= h1) {
      const t = (hour - h0) / (h1 - h0 || 1);
      const sky = SKIES[k0].map((c, j) => mixRgb(c, SKIES[k1][j], t));
      const dark = lerp(k0 === "night" ? 1 : k0 === "day" ? 0 : 0.45, k1 === "night" ? 1 : k1 === "day" ? 0 : 0.45, t);
      return { sky, dark };
    }
  }
  return { sky: SKIES.night, dark: 1 };
}

export const VIEWS = [
  { id: "street", name: "Rainy Street", blurb: "Shopfronts and flats across the road, the lamps reflected in the wet." },
  { id: "canal", name: "Neon Canal", blurb: "Signs over the water and a little footbridge." },
  { id: "pines", name: "Pine Woods", blurb: "Rows of pines fading into mist." },
  { id: "shore", name: "Sea Shore", blurb: "A bay, the headland, and the moon's path on the water." },
  { id: "meadow", name: "Meadow Hill", blurb: "Rolling hills and one old tree." },
  { id: "snow", name: "Snowy Cabin", blurb: "Firs, deep snow, and a cabin with its lamp lit." },
  { id: "lake", name: "Mountain Lake", blurb: "Peaks in still water. Northern lights on clear nights." },
  { id: "rooftops", name: "Rooftops", blurb: "Chimneys and attic windows over the old town." },
];

/** Times of day you can pin the window to; "clock" follows your own. */
export const TIMES = [
  { id: "clock", label: "My clock" }, { id: "morning", label: "Morning", hour: 7.4 }, { id: "day", label: "Day", hour: 13 },
  { id: "dusk", label: "Dusk", hour: 19.1 }, { id: "night", label: "Night", hour: 23 },
];
export const hourOf = (time, now) => TIMES.find((x) => x.id === time)?.hour ?? now;

// ---- shapes built once per view (normalised 0..1 coordinates, so any window size works) ----

function ridge(r, base, amp, waves = 3) {
  const parts = Array.from({ length: waves }, () => [1 + r() * 3, r() * TAU, amp * (0.4 + r() * 0.6)]);
  return Array.from({ length: 49 }, (_, i) => { const x = i / 48; return [x, base + parts.reduce((s, [f, p, a]) => s + Math.sin(x * f * TAU + p) * a, 0)]; });
}

function peaks(r, base, height, count) {
  const pts = [[0, base - height * 0.3]];
  for (let i = 1; i <= count * 2; i++) {
    const x = i / (count * 2), up = i % 2 === 1;
    pts.push([x + (r() - 0.5) * 0.03, up ? base - height * (0.55 + r() * 0.45) : base - height * (0.1 + r() * 0.25)]);
  }
  return pts;
}

function buildings(r, { from = 0, to = 1, top = [0.25, 0.5], base = 0.75, w = [0.05, 0.1], lit = 0.35 }) {
  const out = [];
  for (let x = from - 0.02; x < to; ) {
    const bw = w[0] + r() * (w[1] - w[0]), t = top[0] + r() * (top[1] - top[0]);
    const cols = Math.max(2, Math.round(bw / 0.018)), rows = Math.max(2, Math.round((base - t) / 0.05));
    const windows = [];
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols; i++) windows.push([x + (i + 0.5) * (bw / cols), t + 0.03 + j * ((base - t - 0.05) / rows), r(), r()]);
    out.push({ x, w: bw, top: t, windows, lit, roof: r() < 0.3 ? "peak" : r() < 0.5 ? "step" : "flat" });
    x += bw + r() * 0.006;
  }
  return out;
}

function trees(r, n, y0, y1, h0, h1) {
  return Array.from({ length: n }, () => ({ x: r(), y: y0 + r() * (y1 - y0), h: h0 + r() * (h1 - h0), lean: (r() - 0.5) * 0.02 })).sort((a, b) => a.y - b.y);
}

const GEOMETRY = {
  street: (r) => ({ back: buildings(r, { top: [0.18, 0.38], base: 0.66, w: [0.06, 0.12], lit: 0.2 }), front: buildings(r, { top: [0.3, 0.5], base: 0.76, w: [0.09, 0.16], lit: 0.32 }), lamps: [0.12, 0.45, 0.78] }),
  canal: (r) => ({
    left: buildings(r, { from: 0, to: 0.42, top: [0.16, 0.36], base: 0.64, w: [0.07, 0.12], lit: 0.4 }),
    right: buildings(r, { from: 0.58, to: 1, top: [0.12, 0.34], base: 0.64, w: [0.07, 0.12], lit: 0.4 }),
    signs: [[0.06, 0.4, 0.06, 0.035, [255, 92, 170]], [0.22, 0.3, 0.035, 0.11, [80, 220, 255]], [0.68, 0.36, 0.07, 0.035, [255, 190, 80]], [0.86, 0.24, 0.035, 0.12, [160, 120, 255]], [0.33, 0.5, 0.05, 0.03, [120, 255, 190]]],
  }),
  pines: (r) => ({ rows: [trees(r, 34, 0.5, 0.56, 0.1, 0.16), trees(r, 24, 0.6, 0.68, 0.16, 0.24), trees(r, 12, 0.76, 0.86, 0.3, 0.42)] }),
  shore: (r) => ({ head: ridge(r, 0.56, 0.05), near: [[0, 0.9], [0.2, 0.86], [0.45, 0.88], [0.7, 0.84], [1, 0.86]] }),
  meadow: (r) => ({ far: ridge(r, 0.58, 0.05), mid: ridge(r, 0.68, 0.04), near: ridge(r, 0.8, 0.03), fence: Array.from({ length: 9 }, (_, i) => 0.04 + i * 0.07) }),
  snow: (r) => ({ far: peaks(r, 0.6, 0.18, 5), firs: [trees(r, 20, 0.6, 0.66, 0.1, 0.16), trees(r, 7, 0.78, 0.9, 0.26, 0.4)], flakes: Array.from({ length: 220 }, () => [r(), r(), 0.5 + r()]) }),
  lake: (r) => ({ far: peaks(r, 0.6, 0.38, 4), near: peaks(r, 0.6, 0.2, 7), shore: trees(r, 26, 0.6, 0.62, 0.04, 0.08) }),
  rooftops: (r) => ({
    far: buildings(r, { top: [0.3, 0.46], base: 0.62, w: [0.04, 0.08], lit: 0.25 }),
    roofs: Array.from({ length: 6 }, (_, i) => ({ x: -0.05 + i * 0.19 + r() * 0.03, w: 0.2 + r() * 0.06, y: 0.64 + r() * 0.1, h: 0.16 + r() * 0.08, chimney: r(), lit: r() < 0.55, wins: [r(), r(), r()] })),
  }),
};

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.view = "street";
    this.levels = {};      // eased copies of the sound levels
    this.target = {};
    this.glow = 0;         // thunder lighting the clouds, eased
    this.chimeSway = 0;
    this.still = false;
    this.geo = {};
    const r = rng(27);
    this.stars = Array.from({ length: 120 }, () => [r(), r() * 0.55, 0.4 + r() * 1.2, 0.35 + r() * 0.65]);
    this.clouds = Array.from({ length: 7 }, () => [r(), 0.06 + r() * 0.26, 0.18 + r() * 0.2, 0.05 + r() * 0.06]);
    this.rain = Array.from({ length: 260 }, () => [r(), r(), 0.6 + r() * 0.8]);
    this.glass = Array.from({ length: 46 }, () => [r(), r(), 1.5 + r() * 3.5, 0.15 + r() * 0.6]);
    this.flies = Array.from({ length: 16 }, () => [r(), 0.6 + r() * 0.3, r() * TAU, 0.3 + r() * 0.5]);
    this.birds = Array.from({ length: 5 }, () => [r(), 0.15 + r() * 0.25, 0.5 + r() * 0.6, r() * TAU]);
  }

  set(levels) { this.target = { ...levels }; }
  strike(id) {
    if (id === "thunder") this.glowTarget = 1;
    if (id === "chimes") this.chimeSway = 1;
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), b = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.round(b.width * dpr));
    this.canvas.height = Math.max(1, Math.round(b.height * dpr));
  }

  shapes(id) { return (this.geo[id] ??= GEOMETRY[id](rng(101 + VIEWS.findIndex((v) => v.id === id)))); }

  /** dt in seconds since the last frame; t = seconds since the page opened. */
  frame(t, dt, hour) {
    const k = this.still ? 1 : 1 - Math.exp(-dt * 1.6);
    for (const id of Object.keys({ ...this.target, ...this.levels })) this.levels[id] = lerp(this.levels[id] ?? 0, this.target[id] ?? 0, k);
    if (this.glowTarget) { this.glow = lerp(this.glow, 1, 1 - Math.exp(-dt * 2.2)); if (this.glow > 0.92) this.glowTarget = 0; }
    else this.glow *= Math.exp(-dt * 0.55);
    if (this.still) this.glow = 0;
    this.chimeSway *= Math.exp(-dt * 0.5);
    this.draw(this.still ? 0 : t, hour);
  }

  draw(t, hour) {
    const { g, canvas: { width: W, height: H } } = this, L = this.levels;
    const lv = (id) => L[id] ?? 0;
    const wet = Math.max(lv("rain"), lv("tin"));
    const overcast = Math.min(1, wet * 1.1 + lv("thunder") * 0.7 + (this.view === "snow" ? 0.35 : 0));
    const { sky, dark } = skyAt(hour);
    const cols = sky.map((c, i) => mixRgb(c, mixRgb(GREY[i], [16, 18, 30], dark * 0.8), overcast * 0.75));
    const clear = 1 - overcast;
    const f = { g, W, H, t, lv, dark, cols, clear, overcast, wet };
    // A colour for things in the scene: their day colour, darkened at night and hazed toward the horizon with distance.
    f.tone = (day, depth = 0) => mixRgb(mixRgb(day, [14, 16, 30], dark * 0.8), cols[2], depth * (0.6 - dark * 0.3));
    f.lamp = Math.min(1, Math.max(0, (dark - 0.2) / 0.5));   // how lit the lamps and windows are

    const grad = g.createLinearGradient(0, 0, 0, H * 0.75);
    grad.addColorStop(0, css(cols[0])); grad.addColorStop(0.55, css(cols[1])); grad.addColorStop(1, css(cols[2]));
    g.fillStyle = grad; g.fillRect(0, 0, W, H);

    // Stars and the moon (night, clear sky), or the sun in the day.
    if (dark > 0.3 && clear > 0.05) {
      for (const [x, y, s, a] of this.stars) { g.fillStyle = `rgba(235,238,255,${a * clear * (dark - 0.3) * 1.4})`; g.fillRect(x * W, y * H, s * W / 900, s * W / 900); }
      g.save();
      g.beginPath(); g.rect(0, 0, W, H); g.moveTo(W * 0.79 + W * 0.026, H * 0.165); g.arc(W * 0.79, H * 0.165, W * 0.026, 0, TAU, true); g.clip();
      g.fillStyle = `rgba(246,240,214,${0.9 * clear * dark})`;
      g.beginPath(); g.arc(W * 0.78, H * 0.18, W * 0.028, 0, TAU); g.fill();
      g.restore();
    } else if (clear > 0.05) {
      g.fillStyle = `rgba(255,236,190,${0.75 * clear * (1 - dark)})`;
      g.beginPath(); g.arc(W * 0.22, H * (0.2 + dark * 0.3), W * 0.035, 0, TAU); g.fill();
    }
    if (this.view === "lake" && dark > 0.5 && clear > 0.3) this.aurora(f);

    // Clouds: more and darker with rain; distant thunder lights them from within, slowly.
    const cloudA = 0.12 + overcast * 0.6;
    for (const [x0, y, w, h] of this.clouds) {
      const x = ((x0 + t * 0.004) % 1.4) - 0.2;
      const base = mixRgb([214, 214, 230], [70, 74, 92], overcast);
      const lit = mixRgb(base, [226, 220, 255], this.glow * lv("thunder") * 0.8);
      g.fillStyle = css(mixRgb(lit, [40, 44, 70], dark * 0.6), cloudA);
      g.beginPath(); g.ellipse(x * W, y * H, w * W / 2, h * H, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse((x + w * 0.3) * W, (y - h * 0.5) * H, w * W / 3, h * H * 0.9, 0, 0, TAU); g.fill();
    }

    // Birds glide across in the daytime when the dawn chorus is up.
    if (lv("birds") > 0.02 && dark < 0.6) this.drawBirds(f);

    this[this.view](f, this.shapes(this.view));
    this.weather(f);
  }

  // ---- the eight views ----

  street(f, s) {
    const { g, W, H } = f;
    this.blocks(f, s.back, 0.66, f.tone([70, 76, 98], 0.55));
    this.blocks(f, s.front, 0.76, f.tone([58, 52, 62], 0.15));
    // The road: wet, so lamps and windows lie in it as long soft streaks.
    const road = g.createLinearGradient(0, H * 0.76, 0, H);
    road.addColorStop(0, css(f.tone([64, 66, 76]))); road.addColorStop(1, css(f.tone([36, 38, 46])));
    g.fillStyle = road; g.fillRect(0, H * 0.76, W, H * 0.24);
    g.fillStyle = css(f.tone([150, 150, 150]), 0.5);
    g.fillRect(0, H * 0.775, W, Math.max(1, H * 0.006));
    for (const x of s.lamps) {
      g.fillStyle = css(f.tone([40, 40, 46]));
      g.fillRect(x * W - W * 0.003, H * 0.5, W * 0.006, H * 0.28);
      g.fillRect(x * W - W * 0.003, H * 0.5, W * 0.03, H * 0.008);
      if (f.lamp > 0.02) {
        this.halo(f, (x + 0.027) * W, H * 0.515, W * 0.05, [255, 206, 140], 0.65 * f.lamp);
        this.streak(f, (x + 0.027) * W, H * 0.78, H * 0.2, W * 0.012, [255, 206, 140], 0.35 * f.lamp * (0.4 + f.wet));
      }
    }
  }

  canal(f, s) {
    const { g, W, H, t } = f;
    this.blocks(f, s.left, 0.64, f.tone([66, 60, 80], 0.2));
    this.blocks(f, s.right, 0.64, f.tone([60, 58, 82], 0.25));
    const glow = 0.25 + 0.75 * f.lamp;
    for (const [x, y, w, h, c] of s.signs) {
      g.save(); g.shadowColor = css(c, 0.9 * glow); g.shadowBlur = W * 0.012;
      g.fillStyle = css(mixRgb(c, [255, 255, 255], 0.25), 0.55 + 0.4 * glow);
      g.fillRect(x * W, y * H, w * W, h * H); g.restore();
    }
    // Water with the signs reflected, wavering slowly.
    const water = g.createLinearGradient(0, H * 0.64, 0, H);
    water.addColorStop(0, css(f.tone([40, 58, 84]))); water.addColorStop(1, css(f.tone([18, 26, 42])));
    g.fillStyle = water; g.fillRect(0, H * 0.64, W, H * 0.36);
    for (const [x, , w, , c] of s.signs) this.streak(f, (x + w / 2) * W, H * 0.645, H * 0.3, w * W * 0.8, c, 0.4 * glow);
    g.fillStyle = `rgba(220,235,255,${0.08 + 0.06 * f.lamp})`;
    for (let i = 0; i < 7; i++) { const y = 0.67 + i * 0.045, dx = Math.sin(t * 0.3 + i * 1.9) * 0.02; g.fillRect((0.1 + dx + (i % 3) * 0.25) * W, y * H, W * 0.12, Math.max(1, H * 0.003)); }
    // A footbridge over the water.
    g.strokeStyle = css(f.tone([44, 40, 52])); g.lineWidth = H * 0.018;
    g.beginPath(); g.moveTo(W * 0.3, H * 0.66); g.quadraticCurveTo(W * 0.5, H * 0.52, W * 0.7, H * 0.66); g.stroke();
    g.lineWidth = Math.max(1, H * 0.004);
    g.beginPath(); g.moveTo(W * 0.31, H * 0.62); g.quadraticCurveTo(W * 0.5, H * 0.48, W * 0.69, H * 0.62); g.stroke();
    for (let i = 1; i < 8; i++) { const x = 0.3 + i * 0.05, y = 0.66 - Math.sin((i / 8) * Math.PI) * 0.07; g.beginPath(); g.moveTo(x * W, y * H); g.lineTo(x * W, (y - 0.04) * H); g.stroke(); }
  }

  pines(f, s) {
    s.rows.forEach((row, depth) => {
      const fill = css(f.tone([34, 66, 52], [0.75, 0.4, 0][depth]));
      this.ground(f, row[0].y + 0.02, fill);
      for (const p of row) this.pine(f, p, fill, depth === 2 ? f.lv("wind") : 0);
      if (depth < 2) this.mist(f, row[0].y + 0.03, 0.08, [0.3, 0.2][depth] * (1 - f.dark * 0.5));
    });
    if (f.lv("stream") > 0.01) this.stream(f, 0.92);
  }

  shore(f, s) {
    const { g, W, H, t, lv } = f;
    this.fill(f, s.head, css(f.tone([58, 70, 84], 0.45)));
    const top = H * 0.6;
    const sea = g.createLinearGradient(0, top, 0, H);
    sea.addColorStop(0, css(f.tone([70, 120, 160], 0.3))); sea.addColorStop(1, css(f.tone([30, 60, 96])));
    g.fillStyle = sea; g.fillRect(0, top, W, H - top);
    const swell = 0.4 + lv("waves");
    for (let i = 0; i < 4; i++) {
      const y = top + H * (0.04 + i * 0.06) + Math.sin(t * 0.6 + i * 1.7) * H * 0.006 * swell;
      g.fillStyle = `rgba(225,238,255,${(0.12 + 0.12 * lv("waves")) * (1 - i * 0.2)})`;
      g.fillRect(0, y, W, Math.max(1, H * 0.004));
    }
    const glint = f.clear * Math.max(0, f.dark - 0.3) * 1.3;
    if (glint > 0.02) for (let i = 0; i < 10; i++) {
      const w = W * (0.012 + 0.03 * (1 - i / 10)) * (0.75 + 0.25 * Math.sin(t * 0.4 + i * 1.3));
      g.fillStyle = `rgba(246,240,214,${glint * (0.55 - i * 0.045)})`;
      g.fillRect(W * 0.78 - w / 2, top + H * (0.01 + i * 0.022), w, Math.max(1, H * 0.004));
    }
    // Sand, and the foam line breathing in and out.
    this.fill(f, s.near, css(f.tone([196, 176, 136])));
    const foam = 0.84 + Math.sin(t * 0.35) * 0.01 * swell;
    g.strokeStyle = `rgba(240,246,255,${0.35 + 0.2 * lv("waves")})`; g.lineWidth = Math.max(1, H * 0.005);
    g.beginPath(); for (let i = 0; i <= 40; i++) { const x = i / 40; const y = foam + Math.sin(x * 9 + t * 0.3) * 0.006; i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H); } g.stroke();
    // A lighthouse on the headland, its lamp lit (steady: it doesn't sweep).
    const lx = W * 0.14, ly = H * 0.52;
    g.fillStyle = css(f.tone([226, 222, 214])); g.fillRect(lx - W * 0.006, ly - H * 0.1, W * 0.012, H * 0.1);
    g.fillStyle = css(f.tone([190, 70, 60])); g.fillRect(lx - W * 0.006, ly - H * 0.07, W * 0.012, H * 0.02);
    if (f.lamp > 0.02) this.halo(f, lx, ly - H * 0.105, W * 0.025, [255, 230, 170], 0.8 * f.lamp);
  }

  meadow(f, s) {
    const { g, W, H, t, lv } = f;
    this.fill(f, s.far, css(f.tone([110, 150, 110], 0.5)));
    this.fill(f, s.mid, css(f.tone([90, 140, 84], 0.25)));
    if (lv("stream") > 0.01) this.stream(f, 0.86);
    this.fill(f, s.near, css(f.tone([76, 124, 66])));
    const sway = lv("wind") * (0.05 + 0.03 * Math.sin(t * 0.6) + 0.02 * Math.sin(t * 1.7));
    this.tree(W * 0.78, H * 0.68, H * 0.42, sway, css(f.tone([44, 70, 46], 0.15)));
    g.strokeStyle = css(f.tone([110, 86, 60])); g.lineWidth = Math.max(1, H * 0.006);
    for (const x of s.fence) { g.beginPath(); g.moveTo(x * W, H * 0.88); g.lineTo(x * W, H * 0.82); g.stroke(); }
    g.beginPath(); g.moveTo(s.fence[0] * W, H * 0.835); g.lineTo(s.fence.at(-1) * W, H * 0.835); g.stroke();
    g.beginPath(); g.moveTo(s.fence[0] * W, H * 0.86); g.lineTo(s.fence.at(-1) * W, H * 0.86); g.stroke();
  }

  snow(f, s) {
    const { g, W, H, t, lv } = f;
    this.fill(f, s.far, css(f.tone([150, 160, 190], 0.5)));
    this.fill(f, s.far.map(([x, y]) => [x, y + 0.004]), css(f.tone([236, 240, 250], 0.4), 0.4));
    const snowFill = css(mixRgb(f.tone([226, 232, 244]), [110, 120, 158], f.dark * 0.55));   // snow stays pale under the moon
    this.ground(f, 0.64, css(f.tone([210, 218, 236], 0.2)));
    for (const p of s.firs[0]) this.pine(f, p, css(f.tone([40, 64, 66], 0.45)), 0, snowFill);
    this.ground(f, 0.76, snowFill);
    // The cabin, its windows lit as the day goes, smoke drifting from the chimney.
    const cx = W * 0.32, cy = H * 0.8, cw = W * 0.14, ch = H * 0.12;
    g.fillStyle = css(f.tone([96, 62, 44])); g.fillRect(cx, cy - ch, cw, ch);
    g.fillStyle = snowFill; g.beginPath(); g.moveTo(cx - cw * 0.08, cy - ch); g.lineTo(cx + cw / 2, cy - ch * 1.75); g.lineTo(cx + cw * 1.08, cy - ch); g.fill();
    g.fillStyle = css(f.tone([80, 50, 38])); g.fillRect(cx + cw * 0.7, cy - ch * 1.75, cw * 0.1, ch * 0.4);
    const win = mixRgb(f.tone([70, 70, 80]), [255, 200, 120], 0.25 + 0.75 * f.lamp);
    g.fillStyle = css(win); g.fillRect(cx + cw * 0.18, cy - ch * 0.7, cw * 0.22, ch * 0.36); g.fillRect(cx + cw * 0.6, cy - ch * 0.7, cw * 0.22, ch * 0.36);
    if (f.lamp > 0.05) this.halo(f, cx + cw * 0.5, cy - ch * 0.5, cw * 0.9, [255, 190, 110], 0.25 * f.lamp);
    for (let i = 0; i < 6; i++) {
      const k = ((t * 0.05 + i / 6) % 1), x = cx + cw * 0.75 + Math.sin(k * 5 + i) * W * 0.01 + k * W * 0.04 * (0.4 + lv("wind")), y = cy - ch * 1.8 - k * H * 0.2;
      g.fillStyle = `rgba(230,232,240,${0.25 * (1 - k)})`; g.beginPath(); g.arc(x, y, W * (0.008 + k * 0.02), 0, TAU); g.fill();
    }
    for (const p of s.firs[1]) this.pine(f, p, css(f.tone([34, 56, 52])), lv("wind"), snowFill);
    // Snow falling, slowly, slanting with the wind.
    const slant = 0.05 + lv("wind") * 0.3;
    g.fillStyle = "rgba(250,252,255,.8)";
    for (const [x, y0, sz] of s.flakes) {
      const y = (y0 + t * 0.03 * sz) % 1, xx = (((x + y * slant + Math.sin(t * 0.4 + x * 20) * 0.006) % 1) + 1) % 1;
      g.fillRect(xx * W, y * H, sz * W / 500, sz * W / 500);
    }
  }

  lake(f, s) {
    const { g, W, H, t } = f;
    const far = css(f.tone([120, 130, 160], 0.55)), near = css(f.tone([70, 90, 100], 0.2));
    this.fill(f, s.far, far, 0.6);
    this.fill(f, s.far.map(([x, y]) => [x, y + 0.01]), "rgba(245,248,255,.5)", 0.6, true);
    this.fill(f, s.near, near, 0.6);
    // The lake: the mountains upside down, a little darker, with slow ripple lines.
    const top = H * 0.6;
    const water = g.createLinearGradient(0, top, 0, H);
    water.addColorStop(0, css(f.cols[2])); water.addColorStop(1, css(f.tone([30, 50, 70])));
    g.fillStyle = water; g.fillRect(0, top, W, H - top);
    g.save(); g.beginPath(); g.rect(0, top, W, H - top); g.clip();
    g.globalAlpha = 0.55; g.translate(0, 2 * top); g.scale(1, -1);
    this.fill(f, s.far, far, 0.6); this.fill(f, s.near, near, 0.6);
    g.restore();
    g.fillStyle = "rgba(230,240,255,.14)";
    for (let i = 0; i < 8; i++) { const y = 0.63 + i * 0.045, dx = Math.sin(t * 0.25 + i * 2.1) * 0.03; g.fillRect((0.05 + dx + (i * 0.37) % 0.7) * W, y * H, W * (0.1 + (i % 3) * 0.05), Math.max(1, H * 0.003)); }
    for (const p of s.shore) this.pine(f, p, css(f.tone([30, 50, 44], 0.1)), 0);
  }

  rooftops(f, s) {
    const { g, W, H, lv } = f;
    this.blocks(f, s.far, 0.62, f.tone([76, 70, 96], 0.5));
    for (const r of s.roofs) {
      const x = r.x * W, y = r.y * H, w = r.w * W, h = r.h * H;
      g.fillStyle = css(f.tone([62, 56, 66], 0.05));
      g.fillRect(x, y, w, H - y);
      g.fillStyle = css(f.tone([120, 70, 60], 0.05));
      g.beginPath(); g.moveTo(x - w * 0.04, y); g.lineTo(x + w * 0.5, y - h); g.lineTo(x + w * 1.04, y); g.fill();
      g.fillStyle = css(f.tone([80, 60, 58]));
      g.fillRect(x + w * (0.15 + r.chimney * 0.6), y - h * 0.9, w * 0.07, h * 0.5);
      const lit = r.lit ? mixRgb(f.tone([60, 60, 70]), [255, 204, 130], 0.2 + 0.8 * f.lamp) : f.tone([50, 52, 60]);
      g.fillStyle = css(lit); g.fillRect(x + w * 0.44, y - h * 0.45, w * 0.12, h * 0.3);
      r.wins.forEach((k, j) => {
        const on = k < 0.25 + 0.4 * f.lamp;
        g.fillStyle = css(on ? mixRgb(f.tone([60, 60, 70]), [255, 204, 130], 0.2 + 0.7 * f.lamp) : f.tone([44, 44, 54]));
        g.fillRect(x + w * (0.14 + j * 0.28), y + H * 0.05, w * 0.12, H * 0.06);
      });
    }
    // The café cat takes a stroll on the roofs when it's purring.
    if (lv("purr") > 0.02) {
      const cx = W * 0.6, cy = s.roofs[3].y * H - s.roofs[3].h * H * 0.25;
      g.save(); g.globalAlpha = Math.min(1, lv("purr") * 2); g.fillStyle = css(f.tone([24, 22, 30]));
      g.beginPath(); g.ellipse(cx, cy, W * 0.018, H * 0.016, 0, 0, TAU); g.fill();
      g.beginPath(); g.arc(cx + W * 0.018, cy - H * 0.018, W * 0.009, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(cx + W * 0.012, cy - H * 0.028); g.lineTo(cx + W * 0.014, cy - H * 0.042); g.lineTo(cx + W * 0.019, cy - H * 0.03); g.fill();
      g.beginPath(); g.moveTo(cx + W * 0.019, cy - H * 0.028); g.lineTo(cx + W * 0.024, cy - H * 0.042); g.lineTo(cx + W * 0.026, cy - H * 0.026); g.fill();
      g.lineWidth = W * 0.004; g.strokeStyle = g.fillStyle; g.beginPath(); g.moveTo(cx - W * 0.016, cy); g.quadraticCurveTo(cx - W * 0.03, cy - H * 0.01, cx - W * 0.026, cy - H * 0.035); g.stroke();
      g.restore();
    }
  }

  // ---- pieces ----

  blocks(f, list, base, colour) {
    const { g, W, H } = f;
    for (const b of list) {
      g.fillStyle = css(colour);
      g.fillRect(b.x * W, b.top * H, b.w * W + 1, (base - b.top) * H + 1);
      if (b.roof === "peak") { g.beginPath(); g.moveTo(b.x * W, b.top * H); g.lineTo((b.x + b.w / 2) * W, (b.top - 0.04) * H); g.lineTo((b.x + b.w) * W, b.top * H); g.fill(); }
      if (b.roof === "step") g.fillRect((b.x + b.w * 0.3) * W, (b.top - 0.025) * H, b.w * 0.4 * W, 0.026 * H);
      const ww = W * 0.007, wh = H * 0.02;
      for (const [x, y, r1, r2] of b.windows) {
        const on = r1 < b.lit * (0.3 + 0.7 * f.lamp) + 0.04;
        if (!on && f.dark < 0.3) continue;
        const warm = r2 < 0.75 ? [255, 206, 130] : [190, 220, 255];
        g.fillStyle = on ? css(mixRgb(colour, warm, 0.25 + 0.65 * Math.max(f.lamp, 0.25))) : css(mixRgb(colour, [0, 0, 0], 0.25));
        g.fillRect(x * W - ww / 2, y * H, ww, wh);
      }
    }
  }

  fill(f, pts, fill, floor = 1, line = false) {
    const { g, W, H } = f;
    if (line) {
      g.save(); g.strokeStyle = fill; g.lineWidth = Math.max(1, H * 0.004);
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.stroke();
      g.restore(); return;
    }
    g.fillStyle = fill;
    g.beginPath(); g.moveTo(0, floor * H);
    for (const [x, y] of pts) g.lineTo(x * W, y * H);
    g.lineTo(W, floor * H); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fill();
  }

  ground(f, y, fill) { f.g.fillStyle = fill; f.g.fillRect(0, y * f.H, f.W, f.H - y * f.H); }

  pine(f, p, fill, wind, cap) {
    const { g, W, H, t } = f;
    const x = p.x * W, y = p.y * H, h = p.h * H, w = h * 0.42, sway = wind * 0.015 * Math.sin(t * 0.7 + p.x * 9) * h;
    g.fillStyle = fill;
    g.fillRect(x - w * 0.05, y - h * 0.15, w * 0.1, h * 0.15);
    for (let k = 0; k < 3; k++) {
      const top = y - h * (0.42 + k * 0.29), bot = y - h * (0.08 + k * 0.26), half = w * (0.5 - k * 0.12), tip = x + (sway * (k + 1)) / 3 + p.lean * W;
      g.beginPath(); g.moveTo(x - half, bot); g.lineTo(tip, top); g.lineTo(x + half, bot); g.fill();
      if (cap) { g.fillStyle = cap; g.beginPath(); g.moveTo(x - half * 0.45, top + (bot - top) * 0.45); g.lineTo(tip, top); g.lineTo(x + half * 0.45, top + (bot - top) * 0.45); g.fill(); g.fillStyle = fill; }
    }
  }

  tree(x, y, h, sway, fill) {
    const g = this.g;
    g.save(); g.translate(x, y); g.rotate(sway * 0.4);
    g.fillStyle = fill;
    g.fillRect(-h * 0.025, -h * 0.55, h * 0.05, h * 0.55);
    for (const [dx, dy, r] of [[0, -0.78, 0.26], [-0.16, -0.62, 0.2], [0.17, -0.6, 0.21], [0.02, -0.98, 0.16]]) {
      g.save(); g.translate(dx * h, dy * h); g.rotate(sway * 0.8);
      g.beginPath(); g.ellipse(sway * h * 0.3, 0, r * h, r * h * 0.85, 0, 0, TAU); g.fill(); g.restore();
    }
    g.restore();
  }

  mist(f, y, h, a) {
    if (a <= 0.01) return;
    const { g, W, H } = f, grad = g.createLinearGradient(0, (y - h) * H, 0, (y + h) * H);
    grad.addColorStop(0, css(f.cols[2], 0)); grad.addColorStop(0.5, css(mixRgb(f.cols[2], [230, 234, 240], 0.4), a)); grad.addColorStop(1, css(f.cols[2], 0));
    g.fillStyle = grad; g.fillRect(0, (y - h) * H, W, 2 * h * H);
  }

  stream(f, y0) {
    const { g, W, H } = f;
    g.strokeStyle = css(mixRgb([150, 190, 230], [70, 90, 140], f.dark), Math.min(0.85, f.lv("stream") * 1.4));
    g.lineWidth = W * 0.012; g.lineCap = "round";
    g.beginPath();
    for (let i = 0; i <= 30; i++) { const s = i / 30; const x = 0.12 + s * 0.5 + Math.sin(s * 7) * 0.05, y = y0 - 0.06 + s * 0.2; i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H); }
    g.stroke();
  }

  halo(f, x, y, r, c, a) {
    const grad = f.g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, css(c, a)); grad.addColorStop(0.25, css(c, a * 0.5)); grad.addColorStop(1, css(c, 0));
    f.g.fillStyle = grad; f.g.beginPath(); f.g.arc(x, y, r, 0, TAU); f.g.fill();
  }

  /** A reflection in wet ground or water: a soft vertical smear under a light, wavering slowly. */
  streak(f, x, y, len, w, c, a) {
    const { g, t } = f;
    for (let i = 0; i < 6; i++) {
      const yy = y + (i / 6) * len, dx = Math.sin(t * 0.5 + i * 1.3 + x * 0.01) * w * 0.25;
      g.fillStyle = css(c, a * (1 - i / 6) * 0.6);
      g.fillRect(x - w / 2 + dx, yy, w, len / 6 + 1);
    }
  }

  aurora(f) {
    const { g, W, H, t } = f, a = Math.min(1, (f.dark - 0.5) * 2) * f.clear;
    for (let band = 0; band < 3; band++) {
      const grad = g.createLinearGradient(0, H * 0.05, 0, H * 0.45);
      const c = [[90, 240, 180], [80, 200, 255], [170, 120, 255]][band];
      grad.addColorStop(0, css(c, 0)); grad.addColorStop(0.6, css(c, 0.16 * a)); grad.addColorStop(1, css(c, 0));
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(0, H * 0.45);
      for (let i = 0; i <= 40; i++) { const x = i / 40, y = 0.12 + band * 0.05 + Math.sin(x * 5 + band * 2 + t * 0.05) * 0.06 + Math.sin(x * 11 + t * 0.03) * 0.02; g.lineTo(x * W, y * H); }
      g.lineTo(W, H * 0.45); g.closePath(); g.fill();
    }
  }

  drawBirds(f) {
    const { g, W, H, t, lv } = f;
    g.strokeStyle = css(f.tone([40, 40, 50]), Math.min(0.8, lv("birds") * 1.5)); g.lineWidth = Math.max(1, W / 700);
    for (const [x0, y, s, p] of this.birds) {
      const x = ((x0 + t * 0.012 * s) % 1.2) - 0.1, flap = Math.sin(t * 2.2 * s + p) * 0.4, w = W * 0.012 * s;
      g.beginPath(); g.moveTo(x * W - w, y * H - w * flap); g.quadraticCurveTo(x * W - w * 0.4, y * H - w * 0.5, x * W, y * H);
      g.quadraticCurveTo(x * W + w * 0.4, y * H - w * 0.5, x * W + w, y * H - w * flap); g.stroke();
    }
  }

  /** What's on or in the glass, whatever the view: rain, drops, fireflies, chimes, firelight, the café lamp. */
  weather(f) {
    const { g, W, H, t, lv, wet } = f;
    if (lv("crickets") > 0.01 && ["meadow", "pines", "shore", "lake"].includes(this.view)) {
      const n = Math.round(this.flies.length * Math.min(1, lv("crickets") * 1.6)), night = 0.35 + f.dark * 0.65;
      for (let i = 0; i < n; i++) {
        const [x, y, p, s] = this.flies[i];
        const fx = (x + Math.sin(t * 0.08 * s + p) * 0.03) * W, fy = (y + Math.cos(t * 0.06 * s + p) * 0.02) * H;
        this.halo(f, fx, fy, W * 0.008, [250, 240, 150], (0.35 + 0.35 * Math.sin(t * 0.25 * s + p)) * night);
      }
    }
    if (wet > 0.01) {
      const n = Math.round(this.rain.length * wet), slant = 0.08 + lv("wind") * 0.25;
      g.strokeStyle = `rgba(200,210,235,${0.22 + 0.25 * wet})`;
      g.lineWidth = Math.max(1, W / 1100);
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const [x, y0, s] = this.rain[i];
        const y = (y0 + t * 0.9 * s) % 1.1 - 0.05, len = 0.035 * s;
        g.moveTo((x + y * slant) * W, y * H); g.lineTo((x + (y + len) * slant) * W, (y + len) * H);
      }
      g.stroke();
      const m = Math.round(this.glass.length * wet);
      for (let i = 0; i < m; i++) {
        const [x, y0, s, v] = this.glass[i];
        const y = (y0 + t * 0.004 * v) % 1, r = (s * W) / 900;
        g.fillStyle = "rgba(235,240,255,.28)"; g.beginPath(); g.arc(x * W, y * H, r, 0, TAU); g.fill();
        g.fillStyle = "rgba(235,240,255,.10)"; g.fillRect(x * W - r * 0.35, y * H - r * 6, r * 0.7, r * 6);
      }
    }
    if (lv("chimes") > 0.01) this.chimes(W * 0.12, 0, H, t, Math.min(1, lv("chimes") * 2));
    if (lv("fire") > 0.01) {
      const a = lv("fire") * (0.4 + 0.04 * Math.sin(t * 0.5));
      const r = g.createRadialGradient(W * 0.05, H * 1.05, 0, W * 0.05, H * 1.05, W * 0.75);
      r.addColorStop(0, `rgba(255,150,70,${a})`); r.addColorStop(1, "rgba(255,150,70,0)");
      g.fillStyle = r; g.fillRect(0, 0, W, H);
    }
    // The café's hanging lamp, faintly reflected in the glass once it's dark out.
    if (f.dark > 0.35) this.halo(f, W * 0.55, H * 0.1, W * 0.06, [255, 214, 160], 0.12 * (f.dark - 0.35));
  }

  chimes(x, y, H, t, a) {
    const g = this.g, len = H * 0.12, sway = (0.04 + this.chimeSway * 0.12) * Math.sin(t * 1.3);
    g.save(); g.globalAlpha = a; g.translate(x, y);
    g.strokeStyle = "rgba(40,34,30,.9)"; g.lineWidth = Math.max(1, H / 400);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, len * 0.35); g.stroke();
    g.translate(0, len * 0.35);
    g.fillStyle = "rgba(90,70,52,1)"; g.fillRect(-len * 0.28, -2, len * 0.56, H / 160);
    [-0.22, -0.11, 0, 0.11, 0.22].forEach((dx, i) => {
      g.save(); g.translate(dx * len, 0); g.rotate(sway * (1 + i * 0.15));
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, len * 0.15); g.stroke();
      const tube = g.createLinearGradient(-3, 0, 3, 0);
      tube.addColorStop(0, "rgba(150,160,180,1)"); tube.addColorStop(0.5, "rgba(235,238,245,1)"); tube.addColorStop(1, "rgba(130,140,160,1)");
      g.fillStyle = tube; g.fillRect(-len * 0.025, len * 0.15, len * 0.05, len * (0.35 + i * 0.08 - Math.abs(dx) * 0.4));
      g.restore();
    });
    g.restore();
  }
}

/** A small still picture of a view, for the postcards under the window. */
export function postcard(canvas, view, hour) {
  const s = new Scene(canvas);
  s.view = view; s.still = true;
  s.frame(0, 0, hour);
}
