// Planet Forge: seamless planet textures, spinning sprite sheets and GIFs. No DOM: images are { width, height, data }
// with RGBA bytes, so everything here runs (and is tested) in Node. MIT licence, Ignis27 Studios.
//
// The surface is 3D value noise sampled on the sphere, then unwrapped to an equirectangular texture. Because the noise
// lives on the sphere, not on the flat image, the texture wraps left/right with no seam and does not pinch at the poles.

// ---- seeded randomness -------------------------------------------------------------------------------------------
export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = typeof seed === "number" ? seed >>> 0 : hashString(String(seed));
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- noise -------------------------------------------------------------------------------------------------------
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);   // quintic: no creases
export class Noise {
  constructor(seed) {
    const r = rng(seed), p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    this.perm = new Uint16Array(512);
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    this.vals = new Float32Array(256);
    for (let i = 0; i < 256; i++) this.vals[i] = r();
  }
  value(x, y, z) {
    const P = this.perm, V = this.vals;
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
    const X0 = xi & 255, Y0 = yi & 255, Z0 = zi & 255, X1 = (xi + 1) & 255, Y1 = (yi + 1) & 255, Z1 = (zi + 1) & 255;
    const a0 = P[X0] , a1 = P[X1];
    const h = (a, Y, Z) => V[P[P[a + Y] + Z]];
    const x00 = h(a0, Y0, Z0) + u * (h(a1, Y0, Z0) - h(a0, Y0, Z0));
    const x10 = h(a0, Y1, Z0) + u * (h(a1, Y1, Z0) - h(a0, Y1, Z0));
    const x01 = h(a0, Y0, Z1) + u * (h(a1, Y0, Z1) - h(a0, Y0, Z1));
    const x11 = h(a0, Y1, Z1) + u * (h(a1, Y1, Z1) - h(a0, Y1, Z1));
    const y0 = x00 + v * (x10 - x00), y1 = x01 + v * (x11 - x01);
    return y0 + w * (y1 - y0);
  }
  fbm(x, y, z, scale, octaves = 5, ridged = false, off = 0) {
    let total = 0, amp = 0.5, norm = 0, f = scale;
    for (let o = 0; o < octaves; o++) {
      let n = this.value(x * f + off + o * 17.3, y * f - off + o * 5.1, z * f + off * 0.7 + o * 11.7);
      if (ridged) n = 1 - Math.abs(2 * n - 1);
      total += amp * n; norm += amp;
      amp *= 0.5; f *= 2.03;
    }
    return total / norm;
  }
}

// ---- colour ------------------------------------------------------------------------------------------------------
export const hexRgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const rgbHex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
export function hueShift(hex, deg) {
  if (!deg) return hex;
  const [r, g, b] = hexRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return hex;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (((h * 60 + deg) % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbHex([(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255]);
}
/** A 256-entry lookup along a ramp of [stop, hex] pairs. steps > 1 snaps the ramp to that many flat bands (pixel look). */
export function rampLut(stops, steps = 0) {
  const lut = new Float32Array(256 * 3), cols = stops.map(([s, c]) => [s, hexRgb(c)]);
  for (let i = 0; i < 256; i++) {
    let v = i / 255;
    if (steps > 1) v = Math.min(steps - 1, Math.floor(v * steps)) / (steps - 1);
    let k = 0;
    while (k < cols.length - 2 && v > cols[k + 1][0]) k++;
    const [s0, c0] = cols[k], [s1, c1] = cols[Math.min(k + 1, cols.length - 1)];
    const t = s1 > s0 ? Math.max(0, Math.min(1, (v - s0) / (s1 - s0))) : 0;
    for (let j = 0; j < 3; j++) lut[i * 3 + j] = c0[j] + (c1[j] - c0[j]) * t;
  }
  return lut;
}
const at = (lut, v, out) => {
  const i = v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0;
  out[0] = lut[i * 3]; out[1] = lut[i * 3 + 1]; out[2] = lut[i * 3 + 2];
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const snap = (v, steps) => (steps > 1 ? Math.round(v * steps) / steps : v);

// ---- kinds -------------------------------------------------------------------------------------------------------
const OCEAN = [[0, "#071a3a"], [0.5, "#0d3a6e"], [1, "#2a7fb8"]];
export const KINDS = {
  terran: { label: "Terran", ramps: { water: OCEAN, land: [[0, "#d8c48a"], [0.08, "#6f9a45"], [0.4, "#3f6e30"], [0.7, "#7a6a4f"], [1, "#e8e4dc"]] },
    colors: { ice: "#ebf2fa", cloud: "#f5f7fa", atmo: "#8fd0ff" }, sea: 0.5, clouds: 0.45, caps: 0.16 },
  ocean: { label: "Ocean", ramps: { water: OCEAN, land: [[0, "#e0d29a"], [0.15, "#7fae5a"], [1, "#4a7a3a"]] },
    colors: { ice: "#ebf2fa", cloud: "#f5f7fa", atmo: "#8fd0ff" }, sea: 0.68, clouds: 0.6, caps: 0.18 },
  jungle: { label: "Jungle", ramps: { water: [[0, "#0a2a3a"], [1, "#2a8a9a"]], land: [[0, "#c9d27a"], [0.1, "#2f8a4a"], [0.5, "#1d5a33"], [1, "#5fae6a"]] },
    colors: { ice: "#e4f5e8", cloud: "#eef8f0", atmo: "#9cf0b4" }, sea: 0.4, clouds: 0.55, caps: 0 },
  desert: { label: "Desert", ramps: { sand: [[0, "#5a2e17"], [0.35, "#a8592c"], [0.6, "#d89a55"], [0.85, "#f0cf8e"], [1, "#fff0c8"]] },
    colors: { ice: "#fff6e4", cloud: "#fff4e0", atmo: "#ffc58a" }, clouds: 0, caps: 0.06 },
  ice: { label: "Ice", ramps: { ice: [[0, "#5f8fb8"], [0.4, "#a9d4ef"], [0.75, "#e3f4ff"], [1, "#ffffff"]], cracks: [[0, "#2a4a78"], [1, "#4f7fb0"]] },
    colors: { ice: "#ffffff", cloud: "#ffffff", atmo: "#c8f0ff" }, clouds: 0, caps: 0 },
  rock: { label: "Rock (cratered)", ramps: { rock: [[0, "#2c2a2e"], [0.4, "#5d5860"], [0.75, "#8e8790"], [1, "#c8c2c8"]] },
    colors: { ice: "#e8e6ee", cloud: "#ffffff", atmo: "#d6d0e0" }, clouds: 0, caps: 0, craters: 40 },
  lava: { label: "Lava", ramps: { rock: [[0, "#0e0a0a"], [0.5, "#2b1d1b"], [1, "#4a3430"]], glow: [[0, "#7a1405"], [0.5, "#ff5a1a"], [1, "#ffe27a"]] },
    colors: { ice: "#3a2a28", cloud: "#5a4a48", atmo: "#ff7a3a" }, clouds: 0, caps: 0 },
  storm: { label: "Storm world", ramps: { bands: [[0, "#1a0f33"], [0.35, "#4b2a7a"], [0.7, "#8a5cc4"], [1, "#e2c8ff"]] },
    colors: { ice: "#f0e4ff", cloud: "#f4ecff", atmo: "#c8a0ff" }, clouds: 0, caps: 0 },
  toxic: { label: "Toxic", ramps: { bands: [[0, "#0f1609"], [0.45, "#3b5a1c"], [0.75, "#88a63c"], [1, "#d6e9a2"]] },
    colors: { ice: "#eef8c8", cloud: "#e4f0b0", atmo: "#d4ff6a" }, clouds: 0.3, caps: 0 },
  crystal: { label: "Crystal", ramps: { crystal: [[0, "#071a22"], [0.45, "#0f4b5a"], [0.8, "#3fd6d0"], [1, "#e8fffd"]] },
    colors: { ice: "#e8fffd", cloud: "#e8fffd", atmo: "#7ff0e8" }, clouds: 0, caps: 0 },
  gas: { label: "Gas giant", ramps: { bands: [[0, "#4a2c22"], [0.5, "#b07a4e"], [1, "#f2dcb0"]] },
    colors: { spot: "#fff1d8", atmo: "#f0c89a" }, clouds: 0, caps: 0, spots: 1 },
};
export const RAMP_LABELS = {
  water: "Water: deep → shallow", land: "Land: shore → peaks", sand: "Sand: low → high", ice: "Ice: low → high", cracks: "Cracks",
  rock: "Rock: low → high", glow: "Lava glow: cool → hot", bands: "Bands: dark → light", crystal: "Crystal: dark → bright",
};
export const COLOR_LABELS = { ice: "Polar ice", cloud: "Clouds", atmo: "Atmosphere", spot: "Storm spot" };
export const hasSea = (kind) => "sea" in KINDS[kind];

/** Fills in a kind's defaults, then applies a hue shift to every colour. */
export function resolve(opts = {}) {
  const kind = KINDS[opts.kind] ? opts.kind : "terran", K = KINDS[kind];
  const o = {
    kind, seed: String(opts.seed ?? "ignis"), width: opts.width ?? 512, height: opts.height ?? (opts.width ?? 512) / 2,
    detail: opts.detail ?? 1, steps: opts.steps ?? 0, hue: opts.hue ?? 0,
    sea: opts.sea ?? K.sea ?? 0, clouds: opts.clouds ?? K.clouds ?? 0, caps: opts.caps ?? K.caps ?? 0,
    craters: opts.craters ?? K.craters ?? 0, spots: opts.spots ?? K.spots ?? 0,
    ramps: {}, colors: {},
  };
  for (const [k, stops] of Object.entries(K.ramps)) o.ramps[k] = (opts.ramps?.[k] ?? stops).map(([s, c]) => [s, hueShift(c, o.hue)]);
  for (const [k, c] of Object.entries(K.colors)) o.colors[k] = hueShift(opts.colors?.[k] ?? c, o.hue);
  return o;
}

/** min/max of a field over a coarse grid on the sphere: the same at every texture size, so exports match the preview. */
function range(fn) {
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < 48; j++) {
    const lat = Math.PI / 2 - ((j + 0.5) / 48) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let i = 0; i < 96; i++) {
      const lon = ((i + 0.5) / 96) * 2 * Math.PI, v = fn(cl * Math.cos(lon), cl * Math.sin(lon), sl, lat, lon);
      if (v < lo) lo = v; if (v > hi) hi = v;
    }
  }
  return (v) => clamp01((v - lo) / (hi - lo + 1e-9));
}

/**
 * The planet's surface as an equirectangular texture (width = 2 × height), plus its height map and cloud cover.
 * Returns { width, height, data (RGBA), heights (Float32, 0..1), clouds (Float32 alpha, or null), atmo (hex) }.
 */
export function makeSurface(opts) {
  const o = resolve(opts), W = o.width | 0, H = o.height | 0;
  const nz = new Noise(o.seed), r = rng(o.seed + "/shape"), d = o.detail, steps = o.steps;
  const L = {}; for (const [k, s] of Object.entries(o.ramps)) L[k] = rampLut(s, steps);
  const C = {}; for (const [k, c] of Object.entries(o.colors)) C[k] = hexRgb(c);
  const base = (1.7 + r() * 0.8) * d;
  const H0 = range((x, y, z) => nz.fbm(x, y, z, base, 5));
  const height = (x, y, z) => H0(nz.fbm(x, y, z, base, 5));
  const tmp = [0, 0, 0];
  let shade;   // (x, y, z, lat, lon, h, out) -> fills out with rgb

  if (o.kind === "terran" || o.kind === "ocean" || o.kind === "jungle") {
    const sea = Math.max(0.01, Math.min(0.99, o.sea));
    shade = (x, y, z, lat, lon, h, out) => {
      if (h < sea) at(L.water, h / sea, out); else at(L.land, (h - sea) / (1 - sea), out);
    };
  } else if (o.kind === "desert") {
    shade = (x, y, z, lat, lon, h, out) => at(L.sand, h * 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(lat * 9 + h * 6)), out);
  } else if (o.kind === "ice") {
    shade = (x, y, z, lat, lon, h, out) => {
      at(L.ice, h, out);
      const k = snap(clamp01((nz.fbm(x, y, z, 3.2 * d, 4, true, 2.2) - 0.78) * 4), steps);
      if (k > 0) { at(L.cracks, h, tmp); for (let j = 0; j < 3; j++) out[j] += (tmp[j] - out[j]) * k * 0.8; }
    };
  } else if (o.kind === "rock") {
    const cr = rng(o.seed + "/craters"), craters = [];
    for (let i = 0; i < o.craters; i++) {
      const clon = cr() * 2 * Math.PI, clat = (cr() - 0.5) * 2.6, rad = (0.03 + cr() ** 2 * 0.2) / Math.sqrt(d);
      craters.push([Math.cos(clat) * Math.cos(clon), Math.cos(clat) * Math.sin(clon), Math.sin(clat), rad, Math.cos(rad * 1.6)]);
    }
    shade = (x, y, z, lat, lon, h, out) => {
      at(L.rock, h, out);
      let k = 1, rim = 0;
      for (const [cx, cy, cz, rad, cosOut] of craters) {
        const dot = x * cx + y * cy + z * cz;
        if (dot < cosOut) continue;
        const a = Math.acos(Math.min(1, dot));
        rim += Math.exp(-(((a - rad) / (rad * 0.18)) ** 2)) * 0.35;
        if (a < rad) k *= 0.78;
      }
      if (k < 1 || rim > 0.01) {
        rim = snap(Math.min(1, rim), steps);
        for (let j = 0; j < 3; j++) out[j] = out[j] * k + 255 * rim * 0.5;
      }
    };
  } else if (o.kind === "lava") {
    shade = (x, y, z, lat, lon, h, out) => {
      at(L.rock, h, out);
      const g = snap(clamp01((nz.fbm(x, y, z, 2.8 * d, 5, true, 4.4) - 0.72) * 3.6), steps);
      if (g > 0) { at(L.glow, g, tmp); for (let j = 0; j < 3; j++) out[j] += (tmp[j] - out[j]) * g; }
    };
  } else if (o.kind === "storm") {
    const raw = (x, y, z, lat) => {
      const hh = height(x, y, z), sw = nz.fbm(x + hh * 0.8, y + hh * 0.3, z, 2.4 * d, 6, false, 6.6);
      return (0.5 + 0.5 * Math.sin(lat * 8 + sw * 9)) * 0.55 + sw * 0.45;
    };
    const N = range(raw);
    shade = (x, y, z, lat, lon, h, out) => at(L.bands, N(raw(x, y, z, lat)), out);
  } else if (o.kind === "toxic") {
    shade = (x, y, z, lat, lon, h, out) => {
      const warp = nz.fbm(x, y, z, 1.8 * d, 5, false, 3.3);
      at(L.bands, (0.5 + 0.5 * Math.sin(lat * 5 + warp * 7)) * 0.6 + h * 0.4, out);
    };
  } else if (o.kind === "crystal") {
    const raw = (x, y, z) => nz.fbm(x, y, z, 1.6 * d, 6, true, 1.3) ** 2.2, N = range(raw);
    shade = (x, y, z, lat, lon, h, out) => at(L.crystal, N(raw(x, y, z)), out);
  } else {   // gas giant: soft bands warped by noise, plus storm spots
    const freq = 7 + r() * 5, sp = rng(o.seed + "/spots"), spots = [];
    for (let i = 0; i < o.spots; i++) spots.push([sp() * 2 * Math.PI, (sp() - 0.5) * 0.9, (i === 0 ? 0.16 : 0.05 + sp() * 0.06)]);
    shade = (x, y, z, lat, lon, h, out) => {
      const warp = nz.fbm(x, y, z, 1.4 * d, 4, false, 8.8);
      at(L.bands, 0.5 + 0.5 * Math.sin(lat * freq + warp * 5), out);
      const m = 0.85 + 0.3 * nz.fbm(x, y, z, 6, 3, false, 2);
      for (let j = 0; j < 3; j++) out[j] *= m;
      for (const [clon, clat, rad] of spots) {
        const dl = ((lon - clon + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
        const s = snap(Math.exp(-((Math.hypot(dl, (lat - clat) * 2.2) / rad) ** 2)) * 0.8, steps);
        if (s > 0.004) for (let j = 0; j < 3; j++) out[j] += (C.spot[j] - out[j]) * s;
      }
    };
  }

  const data = new Uint8ClampedArray(W * H * 4), heights = new Float32Array(W * H);
  const clouds = o.clouds > 0 ? new Float32Array(W * H) : null;
  const cloudScale = (2.6 + r()) * d, cloudT = 0.72 - o.clouds * 0.36;
  const capLine = 1 - o.caps, out = [0, 0, 0];
  const cosLon = new Float32Array(W), sinLon = new Float32Array(W);
  for (let i = 0; i < W; i++) { const lon = ((i + 0.5) / W) * 2 * Math.PI; cosLon[i] = Math.cos(lon); sinLon[i] = Math.sin(lon); }
  for (let j = 0; j < H; j++) {
    const lat = Math.PI / 2 - ((j + 0.5) / H) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat), alat = Math.abs(lat) / (Math.PI / 2);
    for (let i = 0; i < W; i++) {
      const x = cl * cosLon[i], y = cl * sinLon[i], z = sl, lon = ((i + 0.5) / W) * 2 * Math.PI, k = j * W + i;
      const h = height(x, y, z);
      heights[k] = h;
      shade(x, y, z, lat, lon, h, out);
      if (o.caps > 0 && alat + (nz.fbm(x, y, z, 4, 3, false, 3.1) - 0.5) * 0.25 > capLine)
        for (let c = 0; c < 3; c++) out[c] = out[c] * 0.25 + C.ice[c] * 0.75;
      if (clouds) {
        const a = snap(clamp01((nz.fbm(x, y, z, cloudScale, 5, false, 9.4) - cloudT) * 3.2) * 0.82, steps ? 4 : 0);
        clouds[k] = a;
        for (let c = 0; c < 3; c++) out[c] = out[c] * (1 - a) + C.cloud[c] * a;
      }
      data[k * 4] = out[0]; data[k * 4 + 1] = out[1]; data[k * 4 + 2] = out[2]; data[k * 4 + 3] = 255;
    }
  }
  return { width: W, height: H, data, heights, clouds, atmo: o.colors.atmo, kind: o.kind, seed: o.seed };
}

/** The height map as a grey image (white = high): a bump or displacement map for 3D spheres. */
export function heightImage(s) {
  const data = new Uint8ClampedArray(s.width * s.height * 4);
  for (let k = 0; k < s.heights.length; k++) { const v = s.heights[k] * 255; data.set([v, v, v, 255], k * 4); }
  return { width: s.width, height: s.height, data };
}
/** The cloud layer on its own: white, with the cover as alpha (for a second, slightly larger sphere). */
export function cloudImage(s) {
  if (!s.clouds) return null;
  const data = new Uint8ClampedArray(s.width * s.height * 4);
  for (let k = 0; k < s.clouds.length; k++) data.set([255, 255, 255, s.clouds[k] * 255], k * 4);
  return { width: s.width, height: s.height, data };
}

/** How far rings and moons reach, in planet radii (1 = just the planet). The planet shrinks inside the sprite to fit. */
export function spriteExtent(o) {
  let e = 1;
  if (o.ring > 0) e = Math.max(e, ringRadii(o)[1]);
  if (o.moons > 0) for (const m of moonList(o)) e = Math.max(e, m.orbit + m.r);
  return e;
}
/** Inner and outer ring radius, in planet radii. */
const ringRadii = (o) => [1.25, 1.35 + 0.9 * o.ring];
/** Up to three small moons: orbit (planet radii), size, where on the orbit they start, and their grey. */
function moonList(o) {
  const r = rng(String(o.seed ?? "moons") + "/moons"), out = [];
  const n = Math.max(0, Math.min(3, o.moons | 0));
  for (let i = 0; i < n; i++) out.push({ orbit: 1.45 + i * 0.32 + r() * 0.12, r: 0.12 + r() * 0.08, phase: r(), tone: 150 + r() * 70, warm: r() * 30 });
  return out;
}

/**
 * Rings and moons over a planet already drawn in `data`. Both sit in the planet's equator plane, which the axial
 * tilt turns and `ringOpen` (degrees) tips toward the viewer; the near half passes in front of the planet, the far half
 * behind it. Moons go once round per spin, so a spin sheet still loops.
 */
function addRingsAndMoons(data, S, c, R, o, lx, ly, lz) {
  const tilt = (o.tilt * Math.PI) / 180, ct = Math.cos(tilt), st = Math.sin(tilt);
  const so = Math.max(0.08, Math.sin(((o.ringOpen ?? 18) * Math.PI) / 180));
  const [rin, rout] = ringRadii(o), ringRgb = hexRgb(o.ringColor || "#d9c7a0");
  const bands = rng(String(o.seed ?? "ring") + "/ring"), ring = [];
  for (let i = 0; i < 24; i++) ring.push({ light: 0.7 + bands() * 0.45, alpha: bands() < 0.16 ? 0 : 0.55 + bands() * 0.45 });
  const moons = o.moons > 0 ? moonList(o).map((m) => {
    const a = 2 * Math.PI * (o.rot + m.phase), mx = Math.cos(a) * m.orbit, my = Math.sin(a) * m.orbit * so;
    return { ...m, x: mx * ct - my * st, y: mx * st + my * ct, front: Math.sin(a) < 0 };
  }) : [];
  const steps = o.shadeSteps;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const sx = (px + 0.5 - c) / R, sy = (c - (py + 0.5)) / R, k = (py * S + px) * 4;
    const onPlanet = sx * sx + sy * sy <= 1;
    let col = null, a = 0;
    if (o.ring > 0) {
      const ax = sx * ct + sy * st, ay = -sx * st + sy * ct, rr = Math.hypot(ax, ay / so);
      if (rr >= rin && rr <= rout && (ay < 0 || !onPlanet)) {
        const b = ring[Math.min(ring.length - 1, Math.floor(((rr - rin) / (rout - rin)) * ring.length))];
        // the planet's shadow falls across the far side of the ring
        const shadow = ay > 0 && sx * lx + sy * ly < -0.2 ? 0.45 : 1;
        col = ringRgb.map((v) => v * b.light * shadow); a = b.alpha;
      }
    }
    for (const m of moons) {
      const dx = (sx - m.x) / m.r, dy = (sy - m.y) / m.r, d2 = dx * dx + dy * dy;
      if (d2 > 1 || (!m.front && onPlanet)) continue;
      let lit = Math.max(0, dx * lx + dy * ly + Math.sqrt(1 - d2) * lz);
      if (steps > 0) lit = Math.round(lit * steps) / steps;
      const sh = (o.ambient ?? 0.12) + (1 - (o.ambient ?? 0.12)) * lit;
      col = [m.tone + m.warm, m.tone + m.warm * 0.5, m.tone].map((v) => v * sh); a = 1;
    }
    if (!col || a <= 0) continue;
    const under = data[k + 3] / 255, out = Math.min(1, a + under * (1 - a));
    for (let j = 0; j < 3; j++) data[k + j] = (col[j] * a + data[k + j] * under * (1 - a)) / out;
    data[k + 3] = out * 255;
  }
}

/** A tangent-space normal map from the height map (OpenGL style, green up, as Unity and Godot expect). */
export function normalImage(s, strength = 3) {
  const { width: W, height: H, heights: h } = s, data = new Uint8ClampedArray(W * H * 4);
  const at = (i, j) => h[Math.max(0, Math.min(H - 1, j)) * W + ((i + W) % W)];   // wraps east-west, clamps at the poles
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const dx = (at(i + 1, j) - at(i - 1, j)) * strength * (W / 256), dy = (at(i, j - 1) - at(i, j + 1)) * strength * (H / 128);
    const n = Math.hypot(dx, dy, 1), k = (j * W + i) * 4;
    data[k] = (-dx / n * 0.5 + 0.5) * 255; data[k + 1] = (-dy / n * 0.5 + 0.5) * 255; data[k + 2] = (1 / n * 0.5 + 0.5) * 255; data[k + 3] = 255;
  }
  return { width: W, height: H, data };
}

// ---- the planet as a sprite --------------------------------------------------------------------------------------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const SPRITE_DEFAULTS = { size: 64, rot: 0, tilt: 15, light: 135, ambient: 0.12, shadeSteps: 4, dither: true, glow: 0.5, ring: 0, ringOpen: 18, ringColor: "#d9c7a0", moons: 0 };

/**
 * Draws the planet as a lit disc, turned `rot` of a full turn (0..1). Pixels are sampled, never blended, so the
 * texture's pixel look survives. Returns { width: size, height: size, data } with a transparent background.
 */
export function renderSphere(surface, opts = {}) {
  const o = { ...SPRITE_DEFAULTS, ...opts }, S = o.size | 0, W = surface.width, H = surface.height, src = surface.data;
  const data = new Uint8ClampedArray(S * S * 4), c = S / 2, R = (o.glow > 0 ? c - 1 : c) / spriteExtent({ ...o, seed: o.seed ?? surface.seed });
  const tilt = (o.tilt * Math.PI) / 180, ct = Math.cos(tilt), st = Math.sin(tilt);
  const la = (o.light * Math.PI) / 180;
  let lx = Math.cos(la), ly = Math.sin(la), lz = 0.65;
  const ln = Math.hypot(lx, ly, lz); lx /= ln; ly /= ln; lz /= ln;
  const atmo = hexRgb(surface.atmo || "#9fd4ff"), turn = o.rot * 2 * Math.PI, ramp = o.shadeSteps;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const sx = (px + 0.5 - c) / R, sy = (c - (py + 0.5)) / R, d2 = sx * sx + sy * sy, k = (py * S + px) * 4;
    const lit = Math.max(0, sx * lx + sy * ly + Math.sqrt(Math.max(0, 1 - d2)) * lz);
    if (d2 > 1) {   // a thin halo just outside the disc, on the lit side
      const d = Math.sqrt(d2);
      if (o.glow > 0 && d < 1 + 1.6 / R) {
        const a = o.glow * clamp01(sx * lx + sy * ly + 0.35) * 0.9;
        if (a > 0.08) { data[k] = atmo[0]; data[k + 1] = atmo[1]; data[k + 2] = atmo[2]; data[k + 3] = a * 255; }
      }
      continue;
    }
    const sz = Math.sqrt(1 - d2);
    // roll the spin axis by the tilt, then turn around it
    const ax = sx * ct + sy * st, ay = -sx * st + sy * ct;
    const lat = Math.asin(Math.max(-1, Math.min(1, ay))), lon = Math.atan2(ax, sz) - turn;
    let u = Math.floor(((((lon / (2 * Math.PI)) % 1) + 1) % 1) * W); if (u >= W) u = W - 1;
    let v = Math.floor((0.5 - lat / Math.PI) * H); v = v < 0 ? 0 : v >= H ? H - 1 : v;
    const t = (v * W + u) * 4;
    let shade = lit;
    if (ramp > 0) {
      const lvl = shade * ramp + (o.dither ? BAYER[(px & 3) + (py & 3) * 4] - 0.5 : 0);
      shade = Math.max(0, Math.min(ramp, Math.round(lvl))) / ramp;
    }
    const b = o.ambient + (1 - o.ambient) * shade;
    const rim = o.glow * (1 - sz) ** 2 * (0.3 + 0.7 * lit);
    for (let j = 0; j < 3; j++) data[k + j] = src[t + j] * b * (1 - rim) + atmo[j] * rim;
    data[k + 3] = 255;
  }
  if (o.ring > 0 || o.moons > 0) addRingsAndMoons(data, S, c, R, { ...o, seed: o.seed ?? surface.seed }, lx, ly, lz);
  return { width: S, height: S, data };
}

/** `frames` sprites through one full turn. The turn loops: the frame after the last would be frame 0. */
export function spinFrames(surface, frames, opts = {}) {
  const out = [];
  for (let f = 0; f < frames; f++) out.push(renderSphere(surface, { ...opts, rot: f / frames }));
  return out;
}

/** Lays frames out on a sheet, left to right, `cols` per row. */
export function buildSheet(frames, cols) {
  const fw = frames[0].width, fh = frames[0].height, n = frames.length;
  cols = Math.max(1, Math.min(cols || n, n));
  const rows = Math.ceil(n / cols), W = fw * cols, H = fh * rows, data = new Uint8ClampedArray(W * H * 4);
  frames.forEach((f, i) => {
    const ox = (i % cols) * fw, oy = Math.floor(i / cols) * fh;
    for (let y = 0; y < fh; y++) data.set(f.data.subarray(y * fw * 4, (y + 1) * fw * 4), ((oy + y) * W + ox) * 4);
  });
  return { sheet: { width: W, height: H, data }, cols, rows, frameW: fw, frameH: fh, frames: n };
}
export function sheetJson(b, name, fps) {
  const frames = {};
  for (let i = 0; i < b.frames; i++)
    frames[`${name}_${String(i).padStart(3, "0")}`] = { frame: { x: (i % b.cols) * b.frameW, y: Math.floor(i / b.cols) * b.frameH, w: b.frameW, h: b.frameH } };
  return { frames, animations: { spin: Object.keys(frames) }, meta: { app: "Ignis27 Planet Forge", image: `${name}-spin.png`,
    size: { w: b.sheet.width, h: b.sheet.height }, fps, loop: true } };
}

/** Nearest-neighbour upscale. */
export function scaleImage(img, s) {
  if (s === 1) return img;
  const W = img.width * s, H = img.height * s, data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = ((y / s | 0) * img.width + (x / s | 0)) * 4;
    data.set(img.data.subarray(k, k + 4), (y * W + x) * 4);
  }
  return { width: W, height: H, data };
}

// ---- GIF ---------------------------------------------------------------------------------------------------------
/** Median cut: up to n colours for a list of [rgb24, count]. */
export function medianCut(entries, n) {
  const ch = (c, i) => (c >> (16 - 8 * i)) & 255;
  let boxes = [entries];
  while (boxes.length < n) {
    let best = -1, bestRange = 0, bestCh = 0;
    boxes.forEach((b, bi) => {
      if (b.length < 2) return;
      for (let i = 0; i < 3; i++) {
        let lo = 255, hi = 0;
        for (const [c] of b) { const v = ch(c, i); if (v < lo) lo = v; if (v > hi) hi = v; }
        if (hi - lo > bestRange) { bestRange = hi - lo; best = bi; bestCh = i; }
      }
    });
    if (best < 0) break;
    const b = boxes[best].slice().sort((p, q) => ch(p[0], bestCh) - ch(q[0], bestCh));
    const total = b.reduce((s, e) => s + e[1], 0);
    let acc = 0, cut = 1;
    for (let i = 0; i < b.length - 1; i++) { acc += b[i][1]; if (acc >= total / 2) { cut = i + 1; break; } }
    boxes.splice(best, 1, b.slice(0, cut), b.slice(cut));
  }
  return boxes.map((b) => {
    let r = 0, g = 0, bl = 0, w = 0;
    for (const [c, k] of b) { r += ch(c, 0) * k; g += ch(c, 1) * k; bl += ch(c, 2) * k; w += k; }
    return ((Math.round(r / w) << 16) | (Math.round(g / w) << 8) | Math.round(bl / w)) >>> 0;
  });
}

function lzw(indices, minCode) {
  const out = [], clear = 1 << minCode, eoi = clear + 1;
  let size = minCode + 1, next = eoi + 1, cur = 0, shift = 0, table = new Map();
  const emit = (code) => {
    cur |= code << shift; shift += size;
    while (shift >= 8) { out.push(cur & 255); cur >>>= 8; shift -= 8; }
  };
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i], key = (prefix << 8) | k, hit = table.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix);
    if (next === 4096) { emit(clear); next = eoi + 1; size = minCode + 1; table = new Map(); }
    else { if (next >= 1 << size) size++; table.set(key, next++); }
    prefix = k;
  }
  emit(prefix); emit(eoi);
  if (shift > 0) out.push(cur & 255);
  return out;
}

/**
 * An animated GIF of the frames. Background null = transparent (pixels under half alpha drop out; GIF has no
 * partial transparency), or [r, g, b] to flatten onto. delay is in hundredths of a second; loop 0 = forever.
 * Returns { bytes: Uint8Array, colors, exact } (exact: false when the frames needed more than 256 colours).
 */
export function encodeGif(frames, { delay = 8, loop = 0, background = null } = {}) {
  const w = frames[0].width, h = frames[0].height, transparent = !background;
  const flat = frames.map((f) => {
    const px = new Int32Array(w * h), d = f.data;
    for (let i = 0, k = 0; k < px.length; i += 4, k++) {
      const a = d[i + 3];
      if (transparent) { px[k] = a < 128 ? -1 : (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; continue; }
      const t = a / 255, mix = (j) => Math.round(d[i + j] * t + background[j] * (1 - t));
      px[k] = (mix(0) << 16) | (mix(1) << 8) | mix(2);
    }
    return px;
  });
  const counts = new Map();
  for (const px of flat) for (const c of px) if (c >= 0) counts.set(c, (counts.get(c) || 0) + 1);
  const cap = transparent ? 255 : 256, exact = counts.size <= cap;
  const colors = exact ? [...counts.keys()] : medianCut([...counts.entries()], cap);
  const palette = transparent ? [0, ...colors] : colors, base = transparent ? 1 : 0;
  const index = new Map();
  if (exact) colors.forEach((c, i) => index.set(c, i + base));
  const nearest = (c) => {
    let hit = index.get(c);
    if (hit !== undefined) return hit;
    let best = 0, bd = Infinity;
    const r = c >> 16, g = (c >> 8) & 255, b = c & 255;
    colors.forEach((p, i) => { const d = (r - (p >> 16)) ** 2 + (g - ((p >> 8) & 255)) ** 2 + (b - (p & 255)) ** 2; if (d < bd) { bd = d; best = i; } });
    index.set(c, best + base);
    return best + base;
  };
  let bits = 1; while (1 << bits < Math.max(2, palette.length)) bits++;
  const minCode = Math.max(2, bits), bytes = [];
  const u16 = (v) => bytes.push(v & 255, (v >> 8) & 255);
  bytes.push(..."GIF89a".split("").map((c) => c.charCodeAt(0)));
  u16(w); u16(h); bytes.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);
  for (let i = 0; i < 1 << bits; i++) { const c = palette[i] ?? 0; bytes.push(c >> 16 & 255, c >> 8 & 255, c & 255); }
  bytes.push(0x21, 0xff, 11, ..."NETSCAPE2.0".split("").map((c) => c.charCodeAt(0)), 3, 1); u16(loop); bytes.push(0);
  for (const px of flat) {
    bytes.push(0x21, 0xf9, 4, (2 << 2) | (transparent ? 1 : 0)); u16(delay); bytes.push(0, 0);   // dispose: clear to background
    bytes.push(0x2c); u16(0); u16(0); u16(w); u16(h); bytes.push(0);
    const idx = new Uint8Array(px.length);
    for (let k = 0; k < px.length; k++) idx[k] = px[k] < 0 ? 0 : nearest(px[k]);
    const data = lzw(idx, minCode);
    bytes.push(minCode);
    for (let i = 0; i < data.length; i += 255) { const n = Math.min(255, data.length - i); bytes.push(n); for (let j = 0; j < n; j++) bytes.push(data[i + j]); }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return { bytes: Uint8Array.from(bytes), colors: colors.length, exact };
}

// ---- notes -------------------------------------------------------------------------------------------------------
export function importNotes(name, o, sheet, fps) {
  return `${name}: made with Ignis27 Planet Forge
Kind: ${KINDS[o.kind].label} · seed "${o.seed}" (same settings + seed = the same planet)

FILES
  ${name}.png            surface texture, ${o.width}x${o.height}, equirectangular. Wraps left/right with no seam.
  ${name}-height.png     height map (white = high), same layout: bump or displacement map.
  ${name}-normal.png     normal map from the heights (OpenGL style, green up): set it as the material's normal map.${o.clouds > 0 ? `
  ${name}-clouds.png     cloud layer on its own (white + alpha), for a second, slightly bigger sphere.` : ""}
  ${name}-spin.png       ${sheet.frames} frames of ${sheet.frameW}x${sheet.frameH}, ${sheet.cols} per row: one full turn, loops.
  ${name}-spin.json      frame rectangles (TexturePacker "hash" style) + a "spin" animation at ${fps} fps.
  ${name}.gif            the spin as an animated GIF.
  ${name}-settings.json  every setting, to make this planet again.

3D (TEXTURE ON A SPHERE)
  Unity: import ${name}.png, Wrap Mode U = Repeat, V = Clamp. For a pixel look set Filter Mode = Point and Compression = None.
         Put it on a material on the built-in Sphere (its UVs are equirectangular). Spin the sphere on its Y axis.
  Godot: StandardMaterial3D with the texture as Albedo on a SphereMesh. For a pixel look set Texture Filter = Nearest.
  The height map works as a Unity Height Map / Godot Heightmap (or as a normal map after converting it).

2D (SPRITE SHEET)
  Unity: Sprite Mode = Multiple, Filter Mode = Point, Compression = None. Slice "Grid By Cell Size" ${sheet.frameW}x${sheet.frameH}.
         Drag all ${sheet.frames} sprites into the scene to make a looping clip, then set its sample rate to ${fps}.
  Godot: AnimatedSprite2D > SpriteFrames > "Add frames from sprite sheet": ${sheet.cols} horizontal, ${sheet.rows} vertical.
         Speed ${fps} FPS, Loop on.
`;
}
