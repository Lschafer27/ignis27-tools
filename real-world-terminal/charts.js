// Real World Terminal · small charts drawn as SVG text (no DOM, no library): grouped bars, a dated line and a horizontal
// share bar list. Geometry is worked out by barLayout()/lineLayout() so tests can check that every mark is to scale.
// Every mark has a focusable hit area with an aria-label and data-tip; app.js shows that text as a readout on hover or
// focus. Each chart is always shown next to a table with the same numbers. MIT licence.
import { esc } from "./core.js";
import * as D from "./days.js";

/** Round axis ticks covering lo..hi: { lo, hi, step, ticks }. A range of zero gets some room around it. */
export function niceTicks(lo, hi, count = 4) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = 0; hi = 1; }
  if (hi < lo) [lo, hi] = [hi, lo];
  if (hi === lo) { const pad = Math.abs(hi) * 0.1 || 1; lo -= lo === 0 ? 0 : pad; hi += pad; }
  const raw = (hi - lo) / Math.max(1, count), mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  const a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step, ticks = [];
  for (let v = a; v <= b + step / 2; v += step) ticks.push(Math.round(v / step) * step);
  return { lo: a, hi: b, step, ticks };
}
const r1 = (n) => Math.round(n * 10) / 10;

/** Positions for grouped bars from zero. groups: [{ values: [n, ...] }]. All values must be >= 0. */
export function barLayout(groups, nSeries, { width = 560, height = 200, left = 58, right = 8, top = 10, bottom = 24, atLeast = 0 } = {}) {
  const max = Math.max(0, atLeast, ...groups.flatMap((g) => g.values));
  const t = niceTicks(0, max || 1, 4), plotW = width - left - right, plotH = height - top - bottom, gw = plotW / Math.max(1, groups.length);
  const bw = Math.max(4, Math.min(30, (gw * 0.72 - 2 * (nSeries - 1)) / nSeries)), span = bw * nSeries + 2 * (nSeries - 1);
  const y = (v) => top + plotH - (v / t.hi) * plotH;
  return {
    ticks: t, plot: { left, top, w: plotW, h: plotH }, y,
    groups: groups.map((g, i) => {
      const x0 = left + gw * i + (gw - span) / 2;
      return { x: left + gw * i, w: gw, cx: left + gw * i + gw / 2, bars: g.values.map((v, k) => ({ x: x0 + k * (bw + 2), w: bw, y: y(v), h: top + plotH - y(v), v })) };
    }),
  };
}
/** A bar with rounded data end (4 px) and a square foot on the baseline. */
function barPath(b) {
  if (b.h <= 0.5) return "";
  const r = Math.min(4, b.w / 2, b.h), x = r1(b.x), y = r1(b.y), w = r1(b.w), h = r1(b.h);
  return `M${x},${r1(y + h)}V${r1(y + r)}Q${x},${y} ${r1(x + r)},${y}H${r1(x + w - r)}Q${r1(x + w)},${y} ${r1(x + w)},${r1(y + r)}V${r1(y + h)}Z`;
}
/**
 * groups: [{ label, values, tip }], series: [{ name, cls }]. fmt formats an axis value. Returns SVG text.
 * Hit areas cover the whole column, so the pointer never has to find a thin bar.
 */
export function barChart({ groups, series, fmt = String, title = "Chart", width = 560, height = 200, ref = null }) {
  const L = barLayout(groups, series.length, { width, height, atLeast: ref?.value || 0 });
  let s = `<svg class="viz-svg" viewBox="0 0 ${width} ${height}" role="group" aria-label="${esc(title)}" preserveAspectRatio="xMidYMid meet">`;
  for (const v of L.ticks.ticks) { const y = r1(L.y(v)); s += `<line class="grid${v === 0 ? " base" : ""}" x1="${L.plot.left}" x2="${L.plot.left + L.plot.w}" y1="${y}" y2="${y}"/><text class="ax" x="${L.plot.left - 6}" y="${y + 4}" text-anchor="end">${esc(fmt(v))}</text>`; }
  L.groups.forEach((g, i) => {
    s += `<text class="ax" x="${r1(g.cx)}" y="${height - 7}" text-anchor="middle">${esc(groups[i].label)}</text>`;
    g.bars.forEach((b, k) => { const p = barPath(b); if (p) s += `<path class="bar ${series[k].cls}" d="${p}"/>`; });
    s += `<rect class="hit" x="${r1(g.x)}" y="${L.plot.top}" width="${r1(g.w)}" height="${L.plot.h}" tabindex="0" data-tip="${esc(groups[i].tip)}" aria-label="${esc(groups[i].tip)}"/>`;
  });
  if (ref && ref.value > 0) { const y = r1(L.y(ref.value)); s += `<line class="ref" x1="${L.plot.left}" x2="${L.plot.left + L.plot.w}" y1="${y}" y2="${y}"/><text class="ax ref-t" x="${L.plot.left + L.plot.w - 2}" y="${y - 4}" text-anchor="end">${esc(ref.label)}</text>`; }
  return s + "</svg>";
}

/** Positions for a dated line. points: [{ date, value }] sorted or not. x is proportional to time. */
export function lineLayout(points, { width = 560, height = 200, left = 58, right = 14, top = 12, bottom = 24 } = {}) {
  const pts = [...points].filter((p) => Number.isFinite(p.value) && D.isISO(p.date)).sort((a, b) => a.date.localeCompare(b.date));
  const plotW = width - left - right, plotH = height - top - bottom;
  if (!pts.length) return { pts: [], ticks: niceTicks(0, 1), plot: { left, top, w: plotW, h: plotH }, y: () => top + plotH };
  const vals = pts.map((p) => p.value), t = niceTicks(Math.min(...vals), Math.max(...vals), 4);
  const d0 = D.toDay(pts[0].date), d1 = D.toDay(pts[pts.length - 1].date), span = Math.max(1, d1 - d0);
  const x = (date) => (pts.length === 1 ? left + plotW / 2 : left + ((D.toDay(date) - d0) / span) * plotW);
  const y = (v) => top + plotH - ((v - t.lo) / (t.hi - t.lo)) * plotH;
  return { pts: pts.map((p) => ({ ...p, x: x(p.date), y: y(p.value) })), ticks: t, plot: { left, top, w: plotW, h: plotH }, y, x };
}
/** points: [{ date, value, tip }]. One series, so no legend: the title names it. */
export function lineChart({ points, fmt = String, title = "Chart", width = 560, height = 200, band = null }) {
  const L = lineLayout(points, { width, height });
  let s = `<svg class="viz-svg" viewBox="0 0 ${width} ${height}" role="group" aria-label="${esc(title)}" preserveAspectRatio="xMidYMid meet">`;
  if (band && L.pts.length) {   // the owner's own target range, as a quiet band
    const lo = Math.max(L.ticks.lo, band[0] ?? L.ticks.lo), hi = Math.min(L.ticks.hi, band[1] ?? L.ticks.hi);
    if (hi > lo) s += `<rect class="band" x="${L.plot.left}" width="${L.plot.w}" y="${r1(L.y(hi))}" height="${r1(L.y(lo) - L.y(hi))}"/>`;
  }
  for (const v of L.ticks.ticks) { const y = r1(L.y(v)); s += `<line class="grid" x1="${L.plot.left}" x2="${L.plot.left + L.plot.w}" y1="${y}" y2="${y}"/><text class="ax" x="${L.plot.left - 6}" y="${y + 4}" text-anchor="end">${esc(fmt(v))}</text>`; }
  if (!L.pts.length) return s + `<text class="ax" x="${width / 2}" y="${height / 2}" text-anchor="middle">No entries yet</text></svg>`;
  const first = L.pts[0], last = L.pts[L.pts.length - 1];
  s += `<text class="ax" x="${r1(first.x)}" y="${height - 7}" text-anchor="${L.pts.length === 1 ? "middle" : "start"}">${esc(D.fmt(first.date, true))}</text>`;
  if (L.pts.length > 1) s += `<text class="ax" x="${r1(last.x)}" y="${height - 7}" text-anchor="end">${esc(D.fmt(last.date, true))}</text>`;
  if (L.pts.length > 1) s += `<path class="line" d="${L.pts.map((p, i) => `${i ? "L" : "M"}${r1(p.x)},${r1(p.y)}`).join("")}"/>`;
  for (const p of L.pts) s += `<circle class="dot" cx="${r1(p.x)}" cy="${r1(p.y)}" r="4"/><circle class="hit" cx="${r1(p.x)}" cy="${r1(p.y)}" r="11" tabindex="0" data-tip="${esc(p.tip ?? "")}" aria-label="${esc(p.tip ?? "")}"/>`;
  return s + "</svg>";
}

/** Horizontal share bars as HTML (labels never collide). rows: [{ label, value, text, cls? }] -> HTML text. */
export function shareBars(rows, title = "Breakdown") {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return `<div class="hbars" role="list" aria-label="${esc(title)}">` + rows.map((r) => `<div class="hbar" role="listitem" tabindex="0" data-tip="${esc(r.label)}: ${esc(r.text)}" aria-label="${esc(r.label)}: ${esc(r.text)}">
    <span class="hb-l">${esc(r.label)}</span><span class="hb-t"><i class="${r.cls || "s1"}" style="width:${Math.max(r.value > 0 ? 1 : 0, Math.round((r.value / max) * 1000) / 10)}%"></i></span><span class="hb-v">${esc(r.text)}</span></div>`).join("") + "</div>";
}
/** A chart, its live readout and a legend, wrapped so app.js can find them. */
export function vizBox(svg, { legend = [], hint = "Point at or tab to a mark to read it." } = {}) {
  return `<figure class="viz">${legend.length > 1 ? `<figcaption class="legend">${legend.map((l) => `<span><i class="sw ${l.cls}"></i>${esc(l.name)}</span>`).join("")}</figcaption>` : ""}${svg}<div class="viz-read" aria-live="polite" data-hint="${esc(hint)}">${esc(hint)}</div></figure>`;
}
