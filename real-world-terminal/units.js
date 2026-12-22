// Real World Terminal · Garden lengths (from the Tilth prototype). Everything is stored in centimetres; feet and inches
// or metres are only how it is shown.

export const CM_PER_INCH = 2.54;
export const CM_PER_FOOT = 30.48;

const CM = { in: 2.54, ft: 30.48, cm: 1, m: 100 };
const tidy = (n, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

export function toCm(value, unit) { if (!(unit in CM)) throw new Error(`Unknown unit ${unit}`); return tidy(value * CM[unit]); }
export function fromCm(cm, unit) { if (!(unit in CM)) throw new Error(`Unknown unit ${unit}`); return tidy(cm / CM[unit]); }

/** The units a garden set to "ft" or "m" uses for big and small lengths, its grid square and its snap step. */
export function unitSet(units) {
  return units === "m"
    ? { big: "m", small: "cm", bigName: "metres", smallName: "centimetres", patch: 25, snap: 1, patchName: "25 cm" }
    : { big: "ft", small: "in", bigName: "feet", smallName: "inches", patch: CM_PER_FOOT, snap: CM_PER_INCH, patchName: "1 foot" };
}
export function fmtSmall(cm, units) { const u = unitSet(units).small; return `${tidy(fromCm(cm, u), 1)} ${u}`; }
export function fmtBig(cm, units) { const u = unitSet(units).big; return `${tidy(fromCm(cm, u), 2)} ${u}`; }
/** Position text: "2 ft 6 in" or "75 cm". */
export function fmtPos(cm, units) {
  if (units === "m") return `${tidy(cm, 1)} cm`;
  const inches = tidy(cm / CM_PER_INCH, 1), ft = Math.floor(inches / 12), rest = tidy(inches - ft * 12, 1);
  return ft ? (rest ? `${ft} ft ${rest} in` : `${ft} ft`) : `${rest} in`;
}
export function snapTo(cm, step) { return tidy(Math.round(cm / step) * step); }
