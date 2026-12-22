// Real World Terminal · repeating dates (from the Habitat prototype). A rule repeats from a start date:
//   { unit: "day",   n }            every n days (n = 1 is daily)
//   { unit: "week",  n, days? }     every n weeks; days = weekdays 0 (Mon)..6 (Sun), default the start's weekday
//   { unit: "month", n }            every n months on the start's day of month (31st -> last day of short months)
//   until?: "YYYY-MM-DD"            last possible date (optional)
// All sums are on whole calendar days (see days.js), so month ends, leap days and clock changes cannot shift them.
import * as D from "./days.js";

export const UNITS = ["day", "week", "month"];
export const MAX_N = 366;

/** Problem text for a rule, or null when it is usable. */
export function ruleProblem(rule) {
  if (!rule || typeof rule !== "object") return "no repeat rule";
  if (!UNITS.includes(rule.unit)) return `unknown repeat unit "${rule.unit}"`;
  if (!Number.isInteger(rule.n) || rule.n < 1 || rule.n > MAX_N) return `repeat every must be a whole number from 1 to ${MAX_N}`;
  if (rule.days != null) {
    if (rule.unit !== "week") return "weekdays only go with a weekly rule";
    if (!Array.isArray(rule.days) || !rule.days.length || rule.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6) || new Set(rule.days).size !== rule.days.length) return "weekdays must be a list of distinct days 0-6";
  }
  if (rule.until != null && !D.isISO(rule.until)) return "the end date is not a real date";
  return null;
}

function weekDays(rule, start) { return rule.days?.length ? [...rule.days].sort((a, b) => a - b) : [D.weekday(start)]; }

/** First date the rule falls on that is on or after `date` (and on or after start). null when past `until`. */
export function onOrAfter(rule, start, date) {
  const from = D.maxISO(start, date);
  let hit;
  if (rule.unit === "day") {
    const k = Math.ceil(D.daysBetween(start, from) / rule.n);
    hit = D.addDays(start, k * rule.n);
  } else if (rule.unit === "month") {
    const anchor = D.parseISO(start).d;
    let k = Math.max(0, Math.floor(D.monthsBetween(start, from) / rule.n));
    hit = D.addMonths(start, k * rule.n, anchor);
    while (hit < from) { k++; hit = D.addMonths(start, k * rule.n, anchor); }
  } else {
    const days = weekDays(rule, start), mon0 = D.mondayOf(start);
    let w = Math.floor(D.daysBetween(mon0, D.mondayOf(from)) / 7);
    w = Math.ceil(w / rule.n) * rule.n;   // the first repeat week at or after the one `from` is in
    for (let guard = 0; guard < 3 && !hit; guard++, w += rule.n) {
      const mon = D.addDays(mon0, w * 7);
      for (const d of days) { const c = D.addDays(mon, d); if (c >= from) { hit = c; break; } }
    }
  }
  return rule.until && hit > rule.until ? null : hit;
}
/** First date strictly after `date`. */
export function after(rule, start, date) { return onOrAfter(rule, start, D.addDays(date, 1)); }
export function occursOn(rule, start, date) { return onOrAfter(rule, start, date) === date; }
/** The last date the rule falls on that is on or before `date`, or null if none yet. */
export function onOrBefore(rule, start, date) {
  if (date < start) return null;
  const end = rule.until && rule.until < date ? rule.until : date;
  if (end < start) return null;
  let lo;
  if (rule.unit === "day") {
    const k = Math.floor(D.daysBetween(start, end) / rule.n);
    return D.addDays(start, k * rule.n);
  }
  if (rule.unit === "month") {
    const anchor = D.parseISO(start).d;
    let k = Math.floor(D.monthsBetween(start, end) / rule.n);
    let c = D.addMonths(start, k * rule.n, anchor);
    while (c > end && k > 0) { k--; c = D.addMonths(start, k * rule.n, anchor); }
    return c <= end ? c : null;
  }
  // weekly: step back from at most a repeat cycle earlier
  lo = D.maxISO(start, D.addDays(end, -7 * rule.n - 7));
  let last = null;
  for (let c = onOrAfter({ ...rule, until: undefined }, start, lo); c && c <= end; c = after({ ...rule, until: undefined }, start, c)) last = c;
  return last;
}
/** Every date from `from` to `to` inclusive, at most `limit`. */
export function between(rule, start, from, to, limit = 400) {
  const out = [];
  for (let c = onOrAfter(rule, start, from); c && c <= to && out.length < limit; c = after(rule, start, c)) out.push(c);
  return out;
}

/** Plain-words description of a rule. */
export function describe(rule, start) {
  const n = rule.n, until = rule.until ? `, until ${D.fmt(rule.until, true)}` : "";
  if (isOnce(rule, start)) return `Once, on ${D.fmt(start, true)}`;
  if (rule.unit === "day") return (n === 1 ? "Every day" : `Every ${n} days`) + until;
  if (rule.unit === "month") {
    const d = D.parseISO(start).d, day = d >= 29 ? `the ${ordinal(d)} (or the month's last day)` : `the ${ordinal(d)}`;
    return `${n === 1 ? "Every month" : `Every ${n} months`} on ${day}${until}`;
  }
  const names = weekDays(rule, start).map((d) => D.WEEKDAYS[d].slice(0, 3)).join(", ");
  return `${n === 1 ? "Every week" : `Every ${n} weeks`} on ${names}${until}`;
}
/** A rule that can only fall on its start date. */
export function isOnce(rule, start) { return !!rule.until && rule.until === start; }
export function once(start) { return { unit: "day", n: 1, until: start }; }
export function ordinal(n) { const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" })[n % 10] || "th"; return `${n}${s}`; }
