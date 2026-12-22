// Real World Terminal · calendar days as plain "YYYY-MM-DD" text and whole day numbers (from the Habitat and Tilth
// prototypes). No Date object takes part in the arithmetic, so a clock change (DST) or a time zone can never move a date.
// The real clock is read only by todayISO()/nowHHMM(). Used by Pets, Garden, Home, Money and the household apps. MIT licence.

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
export function daysInMonth(y, m) { return m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31; }

/** "2026-05-01" -> {y, m, d}, or null when it is not a real date between 1900 and 2199. */
export function parseISO(s) {
  const r = typeof s === "string" && /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
  if (!r) return null;
  const y = +r[1], m = +r[2], d = +r[3];
  if (y < 1900 || y > 2199 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}
export function isISO(s) { return parseISO(s) !== null; }
export function makeISO(y, m, d) { return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }

/** Days since 1970-01-01 in the proleptic Gregorian calendar (days_from_civil). */
export function toDay(iso) {
  const p = parseISO(iso);
  if (!p) throw new Error(`"${iso}" is not a date.`);
  const y = p.m <= 2 ? p.y - 1 : p.y;
  const era = Math.floor(y / 400), yoe = y - era * 400;
  const doy = Math.floor((153 * (p.m + (p.m > 2 ? -3 : 9)) + 2) / 5) + p.d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
export function fromDay(n) {
  const z = Math.round(n) + 719468;
  const era = Math.floor(z / 146097), doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1, m = mp < 10 ? mp + 3 : mp - 9;
  return makeISO(yoe + era * 400 + (m <= 2 ? 1 : 0), m, d);
}
export function addDays(iso, n) { return fromDay(toDay(iso) + n); }
/** Whole days from a to b (positive when b is later). */
export function daysBetween(a, b) { return toDay(b) - toDay(a); }
/** 0 = Monday ... 6 = Sunday. 1970-01-01 was a Thursday. */
export function weekday(iso) { return (((toDay(iso) + 3) % 7) + 7) % 7; }
/** The Monday on or before a date. */
export function mondayOf(iso) { return addDays(iso, -weekday(iso)); }
/**
 * The same day-of-month `months` months later. The anchor day is kept: a 31st falls on the last day of a short month,
 * and is back on the 31st the month after (never drifts to the 28th for good).
 */
export function addMonths(iso, months, anchorDay = parseISO(iso).d) {
  const p = parseISO(iso);
  const idx = p.y * 12 + (p.m - 1) + months, y = Math.floor(idx / 12), m = idx - y * 12 + 1;
  return makeISO(y, m, Math.min(anchorDay, daysInMonth(y, m)));
}
/** Whole calendar months from a's month to b's month. */
export function monthsBetween(a, b) { const p = parseISO(a), q = parseISO(b); return (q.y - p.y) * 12 + (q.m - p.m); }
export function firstOfMonth(iso) { const p = parseISO(iso); return makeISO(p.y, p.m, 1); }
export function lastOfMonth(iso) { const p = parseISO(iso); return makeISO(p.y, p.m, daysInMonth(p.y, p.m)); }
export function maxISO(a, b) { return a > b ? a : b; }

/** The owner's own calendar day, read once from the local clock. Everything else takes dates as arguments. */
export function todayISO(now = new Date()) { return makeISO(now.getFullYear(), now.getMonth() + 1, now.getDate()); }
export function nowHHMM(now = new Date()) { return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`; }
export function isHHMM(s) { return typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s); }

/** "May 1", or "May 1, 2026" with the year. */
export function fmt(iso, withYear = false) {
  const p = parseISO(iso);
  return p ? `${MONTHS[p.m - 1].slice(0, 3)} ${p.d}${withYear ? `, ${p.y}` : ""}` : "no date";
}
/** "Wed May 1" */
export function fmtDay(iso) { return isISO(iso) ? `${WEEKDAYS[weekday(iso)].slice(0, 3)} ${fmt(iso)}` : "no date"; }
/** Plain words for a date relative to today: "today", "tomorrow", "3 days ago", "in 5 days". */
export function relative(iso, today) {
  const n = daysBetween(today, iso);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
/** Same calendar day in another year; 29 February becomes 28 February when there isn't one. */
export function addYears(iso, n) { const p = parseISO(iso); return makeISO(p.y + n, p.m, Math.min(p.d, daysInMonth(p.y + n, p.m))); }
export function nextMonth(iso) { const p = parseISO(iso); return p.m === 12 ? makeISO(p.y + 1, 1, 1) : makeISO(p.y, p.m + 1, 1); }
export function monthName(iso) { return MONTHS[parseISO(iso).m - 1]; }
/** An interval { n, unit: "day" | "week" | "month" } added to a date (months keep the day, short months use their last). */
export function addInterval(iso, every) {
  const n = Math.max(1, Math.round(every?.n || 1));
  return every?.unit === "month" ? addMonths(iso, n) : addDays(iso, every?.unit === "week" ? n * 7 : n);
}
