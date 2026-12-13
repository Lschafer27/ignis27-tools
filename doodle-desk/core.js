// Doodle Desk: the pure parts of a sketchbook. Pressure curves, stroke smoothing and spacing, QuickShape (hold still at
// the end of a stroke and it becomes a straight line, an ellipse or a rectangle), a flood fill that tucks under line
// edges, symmetry, and the action log that drives undo, redo and the timelapse. No DOM: Node tests cover it. MIT.

// ---- colour ----

export function hexToRgb(hex) {
  const h = String(hex).replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0").slice(0, 6);
  const n = parseInt(full, 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
}

export const rgbToHex = ([r, g, b]) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

/** The paint tin: 16 pans, named so the picker can say what you're holding. */
export const PANS = [
  ["Lamp black", "#24222a"], ["Graphite", "#5b5a63"], ["Paper white", "#fbf8f1"], ["Raw umber", "#7a5236"],
  ["Burnt sienna", "#b4573a"], ["Vermilion", "#e24a33"], ["Rose", "#e78aa0"], ["Lilac", "#a98bd6"],
  ["Ultramarine", "#3d4fb8"], ["Cerulean", "#3f97d4"], ["Teal", "#2a9d8f"], ["Sap green", "#5b8c3a"],
  ["Leaf", "#9ccc5a"], ["Lemon", "#f3d34a"], ["Ochre", "#d99a2b"], ["Peach", "#f4b183"],
];

// ---- tools ----

export const TOOLS = {
  pencil: { label: "Pencil", key: "p", size: 3, opacity: 0.9, hint: "Grainy, light. Press harder for darker, wider." },
  ink: { label: "Ink pen", key: "i", size: 5, opacity: 1, hint: "Smooth lines that thin and swell with pressure." },
  marker: { label: "Marker", key: "m", size: 16, opacity: 0.55, hint: "Flat, see-through. Overlapping strokes build up; one stroke never darkens itself." },
  water: { label: "Watercolour", key: "w", size: 34, opacity: 0.5, hint: "Soft and wet. Layer washes to deepen colour." },
  eraser: { label: "Eraser", key: "e", size: 24, opacity: 1, hint: "Rubs out on this layer only." },
  fill: { label: "Fill", key: "g", size: 0, opacity: 1, hint: "Fills an enclosed area. It looks at every layer, so it stops at lines on the ink layer." },
  shape: { label: "Stencil", key: "u", size: 6, opacity: 1, hint: "Drag out a shape. Shift keeps it even, Alt grows it from the middle. Cut mode rubs the shape out instead." },
  lasso: { label: "Scissors", key: "l", size: 0, opacity: 1, hint: "Draw round anything to cut it out, then drag it, turn it with the round handle, size it with the square one." },
};

/** Line width at a pen pressure (0..1). Mice report 0.5. */
export function widthAt(tool, size, pressure) {
  const p = Math.max(0.05, Math.min(1, pressure));
  switch (tool) {
    case "pencil": return size * (0.55 + 0.6 * p);
    case "ink": return size * (0.2 + 1.1 * p ** 0.85);
    case "water": return size * (0.7 + 0.5 * p);
    default: return size;
  }
}

/** Pencil darkness follows pressure too. */
export const alphaAt = (tool, opacity, pressure) => (tool === "pencil" ? opacity * (0.35 + 0.65 * Math.max(0.05, Math.min(1, pressure))) : opacity);

// ---- strokes ----

/** Smooths a stroke's points (and their pressure) with a light moving average. amount 0..1. */
export function smooth(points, amount = 0.5) {
  if (points.length < 3 || amount <= 0) return points.map((p) => [...p]);
  const k = 1 - Math.min(0.9, amount * 0.85);
  const out = [[...points[0]]];
  for (let i = 1; i < points.length; i++) {
    const prev = out[i - 1], p = points[i];
    out.push([prev[0] + (p[0] - prev[0]) * k, prev[1] + (p[1] - prev[1]) * k, prev[2] + (p[2] - prev[2]) * k]);
  }
  out[out.length - 1] = [...points[points.length - 1]];   // always end where the pen lifted
  return out;
}

/** Evenly spaced stamps along the stroke, pressure interpolated: [x, y, pressure][]. */
export function stamps(points, spacing) {
  if (!points.length) return [];
  const out = [[...points[0]]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0, p0] = points[i - 1], [x1, y1, p1] = points[i];
    const d = Math.hypot(x1 - x0, y1 - y0);
    let t = spacing - carry;
    while (t <= d) {
      const f = t / d;
      out.push([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, p0 + (p1 - p0) * f]);
      t += spacing;
    }
    carry = d - (t - spacing);
  }
  return out;
}

/** The stroke reflected across a vertical line at x = axis (symmetry drawing). */
export const mirror = (points, axis) => points.map(([x, y, p]) => [2 * axis - x, y, p]);

export function bounds(points, pad = 0) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

/** A rectangle on the page, whole pixels, clamped. null if nothing is left. */
export function clampRect(r, W, H) {
  const x = Math.max(0, Math.floor(r.x)), y = Math.max(0, Math.floor(r.y));
  const x1 = Math.min(W, Math.ceil(r.x + r.w)), y1 = Math.min(H, Math.ceil(r.y + r.h));
  return x1 > x && y1 > y ? { x, y, w: x1 - x, h: y1 - y } : null;
}

export function unionRect(a, b) {
  if (!a) return b; if (!b) return a;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

// ---- QuickShape ----

/**
 * What a wobbly stroke was meant to be: { kind: "line", a, b }, { kind: "ellipse", cx, cy, rx, ry },
 * { kind: "rect", x, y, w, h }, or null when it's just a squiggle.
 */
export function recognise(points) {
  if (points.length < 4) return null;
  const first = points[0], last = points[points.length - 1];
  const b = bounds(points), diag = Math.hypot(b.w, b.h);
  if (diag < 12) return null;
  const chord = Math.hypot(last[0] - first[0], last[1] - first[1]);

  // A line: nothing strays far from the straight path between the ends.
  if (chord > diag * 0.85) {
    let worst = 0;
    for (const [x, y] of points) worst = Math.max(worst, Math.abs((last[1] - first[1]) * x - (last[0] - first[0]) * y + last[0] * first[1] - last[1] * first[0]) / chord);
    if (worst < chord * 0.07) return { kind: "line", a: [first[0], first[1]], b: [last[0], last[1]] };
  }

  // Closed shapes: the pen ends near where it began.
  if (chord > diag * 0.25 || b.w < 8 || b.h < 8) return null;
  const near = Math.min(b.w, b.h) * 0.12;
  let onEdge = 0;
  for (const [x, y] of points) if (Math.min(x - b.x, b.x + b.w - x, y - b.y, b.y + b.h - y) < near) onEdge++;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rx = b.w / 2, ry = b.h / 2;
  let err = 0;
  for (const [x, y] of points) err += Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1);
  err /= points.length;
  if (onEdge / points.length > 0.82 && err > 0.08) return { kind: "rect", x: b.x, y: b.y, w: b.w, h: b.h };
  if (err < 0.13) return { kind: "ellipse", cx, cy, rx, ry };
  return null;
}

/** Points along a recognised shape, so it can be drawn with the same brush as the stroke was. */
export function shapePoints(shape, pressure = 0.6, step = 3) {
  const pts = [];
  if (shape.kind === "line") {
    const n = Math.max(2, Math.ceil(Math.hypot(shape.b[0] - shape.a[0], shape.b[1] - shape.a[1]) / step));
    for (let i = 0; i <= n; i++) pts.push([shape.a[0] + ((shape.b[0] - shape.a[0]) * i) / n, shape.a[1] + ((shape.b[1] - shape.a[1]) * i) / n, pressure]);
  } else if (shape.kind === "ellipse") {
    const n = Math.max(24, Math.ceil((Math.PI * (shape.rx + shape.ry)) / step));
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push([shape.cx + Math.cos(a) * shape.rx, shape.cy + Math.sin(a) * shape.ry, pressure]); }
  } else {
    const { x, y, w, h } = shape, corners = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
    for (let c = 0; c < 4; c++) {
      const [ax, ay] = corners[c], [bx, by] = corners[c + 1], n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
      for (let i = c === 0 ? 0 : 1; i <= n; i++) pts.push([ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, pressure]);
    }
  }
  return pts;
}

// ---- fill ----

/**
 * Flood fill. Reads `sample` (what you see: every layer) to find the area, paints `color` into `target` (the current
 * layer), and spreads one extra pixel so the fill tucks under soft line edges instead of leaving a pale halo.
 * Both are { width, height, data: RGBA bytes }. tolerance 0..255. Returns the filled rectangle, or null.
 */
export function floodFill(sample, target, x, y, [r, g, b], tolerance = 40) {
  const W = sample.width, H = sample.height, s = sample.data;
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return null;
  const at = (y * W + x) * 4, seed = [s[at], s[at + 1], s[at + 2], s[at + 3]];
  const like = (i) => Math.abs(s[i] - seed[0]) + Math.abs(s[i + 1] - seed[1]) + Math.abs(s[i + 2] - seed[2]) + Math.abs(s[i + 3] - seed[3]) <= tolerance * 2;
  const mask = new Uint8Array(W * H), stack = [x, y];
  let x0 = x, x1 = x, y0 = y, y1 = y;
  while (stack.length) {
    const py = stack.pop(), px = stack.pop();
    let lx = px;
    while (lx >= 0 && !mask[py * W + lx] && like((py * W + lx) * 4)) lx--;
    lx++;
    let rx = px;
    while (rx < W && !mask[py * W + rx] && like((py * W + rx) * 4)) rx++;
    rx--;
    if (rx < lx) continue;
    for (let i = lx; i <= rx; i++) mask[py * W + i] = 1;
    x0 = Math.min(x0, lx); x1 = Math.max(x1, rx); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    for (const ny of [py - 1, py + 1]) {
      if (ny < 0 || ny >= H) continue;
      let inRun = false;
      for (let i = lx; i <= rx; i++) {
        const ok = !mask[ny * W + i] && like((ny * W + i) * 4);
        if (ok && !inRun) { stack.push(i, ny); inRun = true; } else if (!ok) inRun = false;
      }
    }
  }
  const t = target.data;
  const paint = (i) => { t[i * 4] = r; t[i * 4 + 1] = g; t[i * 4 + 2] = b; t[i * 4 + 3] = 255; };
  for (let py = Math.max(0, y0 - 1); py <= Math.min(H - 1, y1 + 1); py++) {
    for (let px = Math.max(0, x0 - 1); px <= Math.min(W - 1, x1 + 1); px++) {
      const i = py * W + px;
      if (mask[i] || (px > 0 && mask[i - 1]) || (px < W - 1 && mask[i + 1]) || (py > 0 && mask[i - W]) || (py < H - 1 && mask[i + W])) paint(i);
    }
  }
  return { x: Math.max(0, x0 - 1), y: Math.max(0, y0 - 1), w: Math.min(W - 1, x1 + 1) - Math.max(0, x0 - 1) + 1, h: Math.min(H - 1, y1 + 1) - Math.max(0, y0 - 1) + 1 };
}

// ---- the log: undo, redo, timelapse ----

/**
 * Everything that changed the drawing, in order. Undo moves the last action to `undone`; a new action clears
 * `undone`. The timelapse replays `done` from a blank page. Caps at `max` actions (the oldest fold into the start).
 */
export function newLog() { return { done: [], undone: [], dropped: 0 }; }
export function commit(log, action, max = 400) {
  log.done.push(action);
  log.undone.length = 0;
  if (log.done.length > max) { log.done.shift(); log.dropped++; }
  return log;
}
export function undo(log) { const a = log.done.pop(); if (a) log.undone.push(a); return a ?? null; }
export function redo(log) { const a = log.undone.pop(); if (a) log.done.push(a); return a ?? null; }

/** How many frames a timelapse of these actions gets, and which actions end each frame. */
export function timelapseFrames(actions, frames = 48) {
  const weight = actions.map((a) => (a.points ? Math.max(1, a.points.length / 20) : 1));
  const total = weight.reduce((s, w) => s + w, 0) || 1, out = [];
  let acc = 0;
  actions.forEach((a, i) => {
    acc += weight[i];
    const f = Math.min(frames - 1, Math.floor((acc / total) * frames - 1e-9));
    if (!out.length || out[out.length - 1].frame !== f) out.push({ frame: f, upTo: i });
    else out[out.length - 1].upTo = i;
  });
  return out;
}

// ---- paper ----

export const PAPERS = {
  cream: { label: "Cream", colour: "#f7f1e3", ink: "rgba(120,100,70,.18)" },
  white: { label: "White", colour: "#ffffff", ink: "rgba(90,110,150,.18)" },
  kraft: { label: "Kraft", colour: "#cfae84", ink: "rgba(80,55,30,.22)" },
  night: { label: "Black", colour: "#1d1c22", ink: "rgba(255,255,255,.12)" },
};
export const RULINGS = { plain: "Plain", dots: "Dot grid", grid: "Squares", lines: "Lined" };

// ---- the stencil: shapes from a drag ----

export const SHAPES = {
  line: "Line", arrow: "Arrow", rect: "Box", round: "Rounded box", ellipse: "Ellipse",
  triangle: "Triangle", diamond: "Diamond", polygon: "Polygon", star: "Star", heart: "Heart",
};

/** The two corners a drag makes. square: boxes stay square, lines snap to 15°. centre: the drag starts in the middle. */
export function dragBox([ax, ay], [bx, by], { square = false, centre = false, kind = "rect" } = {}) {
  let dx = bx - ax, dy = by - ay;
  if (square) {
    if (kind === "line" || kind === "arrow") {
      const len = Math.hypot(dx, dy), step = Math.PI / 12, ang = Math.round(Math.atan2(dy, dx) / step) * step;
      dx = Math.cos(ang) * len; dy = Math.sin(ang) * len;
    } else {
      const m = Math.max(Math.abs(dx), Math.abs(dy));
      dx = (dx < 0 ? -1 : 1) * m; dy = (dy < 0 ? -1 : 1) * m;
    }
  }
  return centre ? { a: [ax - dx, ay - dy], b: [ax + dx, ay + dy] } : { a: [ax, ay], b: [ax + dx, ay + dy] };
}

/**
 * A shape's outline as paths: [{ pts: [[x, y]...], closed, solid }]. Lines and arrows run from a to b; every other
 * shape fills the box between them. `solid` paths are always filled (an arrow's head).
 */
export function shapePaths(kind, a, b, { sides = 5, width = 4 } = {}) {
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
  const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i, n));
  switch (kind) {
    case "line": return [{ pts: [[...a], [...b]], closed: false }];
    case "arrow": {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
      const head = Math.min(len * 0.45, Math.max(14, width * 4)), half = head * 0.55;
      const bx = b[0] - ux * head, by = b[1] - uy * head;
      return [{ pts: [[...a], [bx + ux * head * 0.3, by + uy * head * 0.3]], closed: false },
        { pts: [[...b], [bx - uy * half, by + ux * half], [bx + uy * half, by - ux * half]], closed: true, solid: true }];
    }
    case "rect": return [{ pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], closed: true }];
    case "round": {
      const r = Math.min(rx, ry) * 0.45, corners = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]];
      const pts = [];
      for (const [ccx, ccy, start] of corners) for (let i = 0; i <= 8; i++) { const t = start + (i / 8) * (Math.PI / 2); pts.push([ccx + Math.cos(t) * r, ccy + Math.sin(t) * r]); }
      return [{ pts, closed: true }];
    }
    case "ellipse": return [{ pts: ring(96, (i, n) => [cx + Math.cos((i / n) * 2 * Math.PI) * rx, cy + Math.sin((i / n) * 2 * Math.PI) * ry]), closed: true }];
    case "triangle": return [{ pts: [[cx, y0], [x1, y1], [x0, y1]], closed: true }];
    case "diamond": return [{ pts: [[cx, y0], [x1, cy], [cx, y1], [x0, cy]], closed: true }];
    case "polygon": {
      const n = Math.max(3, Math.min(12, Math.round(sides)));
      return [{ pts: ring(n, (i) => { const t = -Math.PI / 2 + (i / n) * 2 * Math.PI; return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]; }), closed: true }];
    }
    case "star": {
      const n = Math.max(3, Math.min(12, Math.round(sides)));
      return [{ pts: ring(n * 2, (i) => { const t = -Math.PI / 2 + (i / (n * 2)) * 2 * Math.PI, k = i % 2 ? 0.45 : 1; return [cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]; }), closed: true }];
    }
    case "heart": {
      // The classic heart curve, fitted to the box: x in [-16, 16], y in [-17, 12] (screen y points down).
      return [{ pts: ring(120, (i, n) => {
        const t = (i / n) * 2 * Math.PI, hx = 16 * Math.sin(t) ** 3, hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        return [cx + (hx / 16) * rx, y0 + ((hy + 12) / 29) * (y1 - y0)];
      }), closed: true }];
    }
    default: return [];
  }
}

// ---- scissors: a freeform piece you can move ----

/** Drops lasso points closer than `gap` to the last one kept (a 20-second outline shouldn't be 2,000 points). */
export function thin(points, gap = 3) {
  const out = [];
  for (const p of points) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= gap) out.push([p[0], p[1]]); }
  return out;
}

export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Twice the signed area: near zero means the outline encloses nothing worth cutting. */
export function polyArea(poly) {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
  return Math.abs(s / 2);
}

/**
 * Where a point of a lifted piece lands. The piece turns and scales about the centre of its box (r), flips there,
 * then moves by dx, dy. t = { dx, dy, s, rot, fx, fy }.
 */
export function placePoint([x, y], r, t) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, k = t.s ?? 1, c = Math.cos(t.rot || 0), s = Math.sin(t.rot || 0);
  const u = (x - cx) * k * (t.fx ? -1 : 1), v = (y - cy) * k * (t.fy ? -1 : 1);
  return [cx + (t.dx || 0) + u * c - v * s, cy + (t.dy || 0) + u * s + v * c];
}

/** The rectangle a moved piece covers. */
export function placedBounds(r, t) {
  return bounds([[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].map((p) => placePoint(p, r, t)));
}
