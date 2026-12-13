// Rain Window: the view through the glass. The sky follows the real time of day; each sound adds what you'd see:
// rain on the glass, clouds that glow softly with distant thunder, a tree in the wind, the sea, a stream, fireflies,
// firelight in the room. Nothing flashes or flickers: every change eases over a second or more, and "still" draws a
// single frame with no motion at all. MIT licence.
import { rng } from "./core.js";

const lerp = (a, b, t) => a + (b - a) * t;
const mixRgb = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// Sky colours (top, middle, horizon) by time of day.
const SKIES = {
  night: [[10, 14, 38], [22, 27, 66], [44, 46, 92]],
  dawn: [[52, 60, 120], [150, 120, 170], [246, 176, 140]],
  day: [[74, 136, 206], [128, 182, 230], [204, 226, 244]],
  dusk: [[42, 36, 92], [122, 76, 128], [238, 140, 104]],
};
const GREY = [[64, 70, 86], [92, 98, 112], [124, 128, 138]];

/** Where in the day we are: a blend of two skies, and how dark it is. */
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

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.levels = {};      // eased copies of the knob levels
    this.target = {};
    this.glow = 0;         // thunder lighting the clouds, eased
    this.chimeSway = 0;
    this.still = false;
    const r = rng(27);
    this.stars = Array.from({ length: 110 }, () => [r(), r() * 0.62, 0.4 + r() * 1.2, 0.35 + r() * 0.65]);
    this.clouds = Array.from({ length: 7 }, () => [r(), 0.06 + r() * 0.3, 0.18 + r() * 0.2, 0.05 + r() * 0.06]);
    this.rain = Array.from({ length: 260 }, () => [r(), r(), 0.6 + r() * 0.8]);
    this.glass = Array.from({ length: 46 }, () => [r(), r(), 1.5 + r() * 3.5, 0.15 + r() * 0.6]);
    this.flies = Array.from({ length: 16 }, () => [r(), 0.55 + r() * 0.35, r() * 6.28, 0.3 + r() * 0.5]);
    this.hillsFar = this.ridge(r, 0.56, 0.05);
    this.hillsNear = this.ridge(r, 0.7, 0.04);
  }

  ridge(r, base, amp) {
    const pts = [], waves = [0, 1, 2].map(() => [1 + r() * 3, r() * 6.28, amp * (0.4 + r() * 0.6)]);
    for (let i = 0; i <= 48; i++) {
      const x = i / 48;
      pts.push([x, base + waves.reduce((s, [f, p, a]) => s + Math.sin(x * f * 6.28 + p) * a, 0)]);
    }
    return pts;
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

  /** dt in seconds since the last frame; t = seconds since the page opened. */
  frame(t, dt, hour) {
    // Ease every level toward its knob (about a second), so the view never jumps.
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
    const overcast = Math.min(1, lv("rain") * 1.1 + lv("thunder") * 0.7);
    const { sky, dark } = skyAt(hour);
    const cols = sky.map((c, i) => mixRgb(c, mixRgb(GREY[i], [16, 18, 30], dark * 0.8), overcast * 0.75));

    const grad = g.createLinearGradient(0, 0, 0, H * 0.75);
    grad.addColorStop(0, css(cols[0])); grad.addColorStop(0.55, css(cols[1])); grad.addColorStop(1, css(cols[2]));
    g.fillStyle = grad; g.fillRect(0, 0, W, H);

    // Stars and moon (night, clear sky), or the sun low in the day.
    const clear = 1 - overcast;
    if (dark > 0.3 && clear > 0.05) {
      for (const [x, y, s, a] of this.stars) { g.fillStyle = `rgba(235,238,255,${a * clear * (dark - 0.3) * 1.4})`; g.fillRect(x * W, y * H, s * W / 900, s * W / 900); }
      // A crescent: the moon's disc with a second disc cut out of it (a hole in the clip, not a painted shadow).
      g.save();
      g.beginPath(); g.rect(0, 0, W, H); g.moveTo(W * 0.79 + W * 0.026, H * 0.165); g.arc(W * 0.79, H * 0.165, W * 0.026, 0, 6.29, true); g.clip();
      g.fillStyle = `rgba(246,240,214,${0.9 * clear * dark})`;
      g.beginPath(); g.arc(W * 0.78, H * 0.18, W * 0.028, 0, 6.29); g.fill();
      g.restore();
    } else if (clear > 0.05) {
      g.fillStyle = `rgba(255,236,190,${0.75 * clear * (1 - dark)})`;
      g.beginPath(); g.arc(W * 0.22, H * (0.2 + dark * 0.3), W * 0.035, 0, 6.29); g.fill();
    }

    // Clouds: more and darker with rain; distant thunder lights them from within, slowly.
    const cloudA = 0.12 + overcast * 0.6;
    for (const [x0, y, w, h] of this.clouds) {
      const x = ((x0 + t * 0.004) % 1.4) - 0.2;
      const base = mixRgb([214, 214, 230], [70, 74, 92], overcast);
      const lit = mixRgb(base, [226, 220, 255], this.glow * lv("thunder") * 0.8);
      g.fillStyle = css(lit, cloudA);
      g.beginPath(); g.ellipse(x * W, y * H, w * W / 2, h * H, 0, 0, 6.29); g.fill();
      g.beginPath(); g.ellipse((x + w * 0.3) * W, (y - h * 0.5) * H, w * W / 3, h * H * 0.9, 0, 0, 6.29); g.fill();
    }

    // Far hills, then the sea, then the near ground with a stream.
    const land = mixRgb([38, 40, 70], [10, 12, 24], dark), near = mixRgb([30, 46, 52], [8, 12, 20], dark);
    this.fillRidge(this.hillsFar, css(mixRgb(land, cols[2], 0.35 * (1 - dark))), W, H);
    if (lv("waves") > 0.01) {
      const a = Math.min(1, lv("waves") * 2);
      const top = H * 0.63;
      g.fillStyle = css(mixRgb([36, 70, 110], [16, 28, 60], dark), a);
      g.fillRect(0, top, W, H * 0.2);
      for (let i = 0; i < 3; i++) {
        const y = top + H * (0.03 + i * 0.045) + Math.sin(t * 0.7 + i * 1.7) * H * 0.006 * lv("waves");
        g.fillStyle = `rgba(220,235,255,${0.2 * a * (1 - i * 0.25)})`;
        g.fillRect(0, y, W, Math.max(1, H * 0.004));
      }
      // The moon's path on the water: short bright strokes under it, breathing slowly.
      const glint = a * clear * Math.max(0, dark - 0.3) * 1.2;
      if (glint > 0.02) for (let i = 0; i < 9; i++) {
        const w = W * (0.012 + 0.03 * (1 - i / 9)) * (0.75 + 0.25 * Math.sin(t * 0.4 + i * 1.3));
        g.fillStyle = `rgba(246,240,214,${glint * (0.55 - i * 0.045)})`;
        g.fillRect(W * 0.78 - w / 2, top + H * (0.008 + i * 0.019), w, Math.max(1, H * 0.004));
      }
    }
    this.fillRidge(this.hillsNear, css(near), W, H);
    if (lv("stream") > 0.01) {
      g.strokeStyle = css(mixRgb([150, 190, 230], [70, 90, 140], dark), Math.min(0.8, lv("stream") * 1.4));
      g.lineWidth = W * 0.012; g.lineCap = "round";
      g.beginPath();
      for (let i = 0; i <= 30; i++) { const s = i / 30; const x = 0.12 + s * 0.5 + Math.sin(s * 7) * 0.05, y = 0.8 + s * 0.22; i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H); }
      g.stroke();
    }

    // A tree on the right, leaning with the wind.
    const sway = lv("wind") * (0.05 + 0.03 * Math.sin(t * 0.6) + 0.02 * Math.sin(t * 1.7));
    this.tree(W * 0.86, H * 0.86, H * 0.5, sway, css(mixRgb([20, 26, 32], [4, 6, 12], dark)));

    // Fireflies on summer nights: slow drift, slow glow.
    if (lv("crickets") > 0.01) {
      const n = Math.round(this.flies.length * Math.min(1, lv("crickets") * 1.6)), night = 0.35 + dark * 0.65;
      for (let i = 0; i < n; i++) {
        const [x, y, p, s] = this.flies[i];
        const fx = (x + Math.sin(t * 0.08 * s + p) * 0.03) * W, fy = (y + Math.cos(t * 0.06 * s + p) * 0.02) * H;
        const a = (0.35 + 0.35 * Math.sin(t * 0.25 * s + p)) * night;
        const r = g.createRadialGradient(fx, fy, 0, fx, fy, W * 0.008);
        r.addColorStop(0, `rgba(250,240,150,${a})`); r.addColorStop(1, "rgba(250,240,150,0)");
        g.fillStyle = r; g.beginPath(); g.arc(fx, fy, W * 0.008, 0, 6.29); g.fill();
      }
    }

    // Rain outside: streaks slanting with the wind.
    if (lv("rain") > 0.01) {
      const n = Math.round(this.rain.length * lv("rain")), slant = 0.08 + lv("wind") * 0.25;
      g.strokeStyle = `rgba(200,210,235,${0.25 + 0.25 * lv("rain")})`;
      g.lineWidth = Math.max(1, W / 1100);
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const [x, y0, s] = this.rain[i];
        const y = (y0 + t * 0.9 * s) % 1.1 - 0.05, len = 0.035 * s;
        g.moveTo((x + y * slant) * W, y * H); g.lineTo((x + (y + len) * slant) * W, (y + len) * H);
      }
      g.stroke();
      // Drops on the glass, sliding down very slowly.
      const m = Math.round(this.glass.length * lv("rain"));
      for (let i = 0; i < m; i++) {
        const [x, y0, s, v] = this.glass[i];
        const y = (y0 + t * 0.004 * v) % 1, r = (s * W) / 900;
        g.fillStyle = "rgba(235,240,255,.28)"; g.beginPath(); g.arc(x * W, y * H, r, 0, 6.29); g.fill();
        g.fillStyle = "rgba(235,240,255,.10)"; g.fillRect(x * W - r * 0.35, y * H - r * 6, r * 0.7, r * 6);
      }
    }

    // Wind chimes hanging just inside the top of the window.
    if (lv("chimes") > 0.01) this.chimes(W * 0.14, 0, H, t, Math.min(1, lv("chimes") * 2));

    // Firelight in the room, reflected on the glass: a warm, slow breathing glow from the lower left.
    if (lv("fire") > 0.01) {
      const a = lv("fire") * (0.42 + 0.04 * Math.sin(t * 0.5));
      const r = g.createRadialGradient(W * 0.05, H * 1.05, 0, W * 0.05, H * 1.05, W * 0.75);
      r.addColorStop(0, `rgba(255,150,70,${a})`); r.addColorStop(1, "rgba(255,150,70,0)");
      g.fillStyle = r; g.fillRect(0, 0, W, H);
    }
  }

  fillRidge(pts, fill, W, H) {
    const g = this.g;
    g.fillStyle = fill;
    g.beginPath(); g.moveTo(0, H);
    for (const [x, y] of pts) g.lineTo(x * W, y * H);
    g.lineTo(W, H); g.closePath(); g.fill();
  }

  tree(x, y, h, sway, fill) {
    const g = this.g;
    g.save(); g.translate(x, y); g.rotate(sway * 0.4);
    g.fillStyle = fill;
    g.fillRect(-h * 0.025, -h * 0.55, h * 0.05, h * 0.55);
    for (const [dx, dy, r] of [[0, -0.78, 0.26], [-0.16, -0.62, 0.2], [0.17, -0.6, 0.21], [0.02, -0.98, 0.16]]) {
      g.save(); g.translate(dx * h, dy * h); g.rotate(sway * 0.8);
      g.beginPath(); g.ellipse(sway * h * 0.3, 0, r * h, r * h * 0.85, 0, 0, 6.29); g.fill(); g.restore();
    }
    g.restore();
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
