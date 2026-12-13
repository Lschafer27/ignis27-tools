// Doodle Desk: how each tool puts paint down. One code path for live drawing and for the timelapse replay, so a
// replayed stroke is exactly the stroke you drew (the pencil's grain is seeded per stroke). MIT licence.
import { widthAt, alphaAt, hexToRgb, floodFill, shapePaths, bounds, clampRect } from "./core.js";

export const W = 1600;
export const H = 1100;

/** Stamp spacing per tool, as a fraction of the brush size. */
const SPACING = { pencil: 0.3, ink: 0.1, marker: 0.12, water: 0.14, eraser: 0.15 };
export const WET = new Set(["marker", "water"]);   // painted on a wet sheet first, laid down when the stroke ends

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turns points into evenly spaced stamps as they arrive (same result as stamping the whole stroke at once). */
export class Stamper {
  constructor(spacing) { this.sp = Math.max(0.5, spacing); this.prev = null; this.carry = 0; }
  static for(action) { return new Stamper(action.size * (SPACING[action.tool] ?? 0.2)); }
  push(p) {
    if (!this.prev) { this.prev = p; return [p]; }
    const [x0, y0, p0] = this.prev, [x1, y1, p1] = p, d = Math.hypot(x1 - x0, y1 - y0), out = [];
    let t = this.sp - this.carry;
    while (t <= d) { const f = t / d; out.push([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, p0 + (p1 - p0) * f]); t += this.sp; }
    this.carry = d - (t - this.sp);
    this.prev = p;
    return out;
  }
}

/** Paints stamps of one stroke. ctx is the layer (pencil, ink, eraser) or the wet sheet (marker, watercolour). */
export function paint(ctx, action, list, rnd) {
  const { tool, size, opacity, sym } = action, [r, g, b] = hexToRgb(action.colour);
  ctx.save();
  if (tool === "eraser") ctx.globalCompositeOperation = "destination-out";
  for (const s of list) {
    const pts = sym ? [s, [W - s[0], s[1], s[2]]] : [s];
    const w = widthAt(tool, size, s[2]) / 2;
    if (tool === "pencil") {
      // Grain: skip some stamps, nudge the rest, keep each faint so pressure builds it up.
      const skip = rnd() < 0.2, jx = (rnd() - 0.5) * w * 0.7, jy = (rnd() - 0.5) * w * 0.7;
      if (skip) continue;
      ctx.fillStyle = `rgba(${r},${g},${b},${alphaAt(tool, opacity, s[2]) * 0.5})`;
      for (const [x, y] of pts) { ctx.beginPath(); ctx.arc(x + jx, y + jy, Math.max(0.6, w * 0.85), 0, 6.2832); ctx.fill(); }
    } else if (tool === "water") {
      for (const [x, y] of pts) {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, w);
        grad.addColorStop(0, `rgba(${r},${g},${b},.14)`); grad.addColorStop(0.7, `rgba(${r},${g},${b},.09)`); grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(x, y, w, 0, 6.2832); ctx.fill();
      }
    } else {
      ctx.fillStyle = tool === "eraser" ? "#000" : `rgb(${r},${g},${b})`;
      for (const [x, y] of pts) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, w), 0, 6.2832); ctx.fill(); }
    }
  }
  ctx.restore();
}

/** Lays a finished wet stroke onto its layer. */
export function layDown(layerCtx, wet, action) {
  layerCtx.save();
  layerCtx.globalAlpha = action.tool === "water" ? Math.min(1, action.opacity * 1.6) : action.opacity;
  layerCtx.drawImage(wet, 0, 0);
  layerCtx.restore();
  wet.getContext("2d").clearRect(0, 0, W, H);
}

/** A whole stroke at once (the timelapse). */
export function drawAction(layerCtx, wet, action) {
  const st = Stamper.for(action), rnd = seeded(action.seed), list = [];
  for (const p of action.points) list.push(...st.push(p));
  if (WET.has(action.tool)) { paint(wet.getContext("2d"), action, list, rnd); layDown(layerCtx, wet, action); }
  else paint(layerCtx, action, list, rnd);
}

function trace(ctx, pts, closed) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (closed) ctx.closePath();
}

let scratch = null;
/** A stencil shape. Drawn at full strength on a scratch sheet first, so an outline over a fill doesn't double up. */
export function drawShape(ctx, a) {
  scratch ??= makeCanvas();
  const g = scratch.getContext("2d");
  g.clearRect(0, 0, W, H);
  g.lineWidth = a.size; g.lineJoin = "round"; g.lineCap = "round";
  g.strokeStyle = g.fillStyle = a.mode === "cut" ? "#000" : a.colour;
  const sets = [shapePaths(a.kind, a.a, a.b, { sides: a.sides, width: a.size })];
  if (a.sym) sets.push(shapePaths(a.kind, [W - a.a[0], a.a[1]], [W - a.b[0], a.b[1]], { sides: a.sides, width: a.size }));
  for (const paths of sets) for (const p of paths) {
    trace(g, p.pts, p.closed);
    if (p.closed && (a.style !== "outline" || p.solid)) g.fill();
    if (!p.closed || a.style !== "fill") g.stroke();
  }
  ctx.save();
  ctx.globalAlpha = a.opacity;
  if (a.mode === "cut") ctx.globalCompositeOperation = "destination-out";
  ctx.drawImage(scratch, 0, 0);
  ctx.restore();
}

/** Scissors without moving: fill the outline, clear it, or keep only what's inside it. */
export function drawPoly(ctx, a) {
  ctx.save();
  trace(ctx, a.poly, true);
  if (a.mode === "fill") { ctx.globalAlpha = a.opacity ?? 1; ctx.fillStyle = a.colour; }
  else { ctx.globalCompositeOperation = a.mode === "keep" ? "destination-in" : "destination-out"; ctx.fillStyle = "#000"; }
  ctx.fill();
  ctx.restore();
}

/** The box a scissors outline cuts from: whole pixels on the page. */
export const pieceRect = (poly) => clampRect(bounds(poly, 2), W, H);

/** Cuts the piece inside poly out of a layer, as its own little canvas. */
export function cutPiece(ctx, poly) {
  const r = pieceRect(poly);
  if (!r) return null;
  const piece = makeCanvas(r.w, r.h), p = piece.getContext("2d");
  p.translate(-r.x, -r.y);
  trace(p, poly, true);
  p.clip();
  p.drawImage(ctx.canvas, 0, 0);
  return { piece, r };
}

/** Draws a cut piece where its transform puts it (see placePoint in core.js). */
export function placePiece(ctx, piece, r, t) {
  ctx.save();
  ctx.translate(r.x + r.w / 2 + (t.dx || 0), r.y + r.h / 2 + (t.dy || 0));
  ctx.rotate(t.rot || 0);
  ctx.scale((t.s ?? 1) * (t.fx ? -1 : 1), (t.s ?? 1) * (t.fy ? -1 : 1));
  ctx.drawImage(piece, -r.w / 2, -r.h / 2);
  ctx.restore();
}

/** A scissors move, all at once: cut the piece (or copy it), then put it down moved, turned, sized or flipped. */
export function applyLift(ctx, a) {
  const cut = cutPiece(ctx, a.poly);
  if (!cut) return;
  if (!a.copy) drawPoly(ctx, { poly: a.poly, mode: "clear" });
  placePiece(ctx, cut.piece, cut.r, a);
}

export function makeCanvas(w = W, h = H) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

/** Layers flattened (bottom first), each at its opacity, onto ctx. */
export function flatten(ctx, layers) {
  for (const l of layers) {
    if (!l.visible || l.removed) continue;
    ctx.globalAlpha = l.opacity;
    ctx.drawImage(l.canvas, 0, 0);
  }
  ctx.globalAlpha = 1;
}

/**
 * Replays a list of actions from a blank page into its own layers. `order` is the layer stack (bottom first) with
 * the visibility and opacity to show them at.
 */
export class Replay {
  constructor(order) {
    this.layers = order.map((l) => ({ ...l, canvas: makeCanvas(), removed: false }));
    this.wet = makeCanvas();
    this.done = 0;
  }
  layer(id) {
    let l = this.layers.find((x) => x.id === id);
    if (!l) { l = { id, visible: false, opacity: 1, canvas: makeCanvas(), removed: false }; this.layers.push(l); }
    return l;
  }
  apply(a) {
    const l = this.layer(a.layer), ctx = l.canvas.getContext("2d");
    if (a.tool === "clear") ctx.clearRect(0, 0, W, H);
    else if (a.tool === "delete-layer") { ctx.clearRect(0, 0, W, H); l.removed = true; }
    else if (a.tool === "fill") {
      const merged = makeCanvas(), mctx = merged.getContext("2d");
      flatten(mctx, this.layers.map((x) => ({ ...x, visible: true })));
      const target = ctx.getImageData(0, 0, W, H);
      if (floodFill(mctx.getImageData(0, 0, W, H), target, a.x, a.y, hexToRgb(a.colour), a.tolerance)) ctx.putImageData(target, 0, 0);
    } else if (a.tool === "shape") drawShape(ctx, a);
    else if (a.tool === "poly") drawPoly(ctx, a);
    else if (a.tool === "lift") applyLift(ctx, a);
    else drawAction(ctx, this.wet, a);
  }
  /** Applies actions up to and including index i. */
  until(actions, i) { while (this.done <= i && this.done < actions.length) this.apply(actions[this.done++]); }
}
