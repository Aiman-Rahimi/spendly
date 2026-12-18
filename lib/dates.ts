/**
 * Calendar dates without time zones. A transaction happens on a day, not at an instant,
 * so dates are stored as UTC midnight and compared as "YYYY-MM-DD".
 */
export const DAY = 86_400_000;

export function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function fromYmd(s: string) {
  return new Date(`${s}T00:00:00.000Z`);
}

/** Today in the visitor's own calendar, as a UTC-midnight date. */
export function today(now = new Date(), tzOffsetMinutes = 0) {
  const local = new Date(now.getTime() - tzOffsetMinutes * 60_000);
  return fromYmd(local.toISOString().slice(0, 10));
}

export function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * DAY);
}

export function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / DAY);
}

export function daysInMonth(year: number, month0: number) {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

/** A budget month. With monthStart 25, "December" runs 25 Nov to 24 Dec. */
export type Period = { start: Date; end: Date; days: number; label: Date };

export function periodFor(d: Date, monthStart = 1): Period {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const startDay = (yy: number, mm: number) => Math.min(monthStart, daysInMonth(yy, mm));
  let start = new Date(Date.UTC(y, m, startDay(y, m)));
  if (d < start) {
    const py = m === 0 ? y - 1 : y;
    const pm = m === 0 ? 11 : m - 1;
    start = new Date(Date.UTC(py, pm, startDay(py, pm)));
  }
  const ny = start.getUTCMonth() === 11 ? start.getUTCFullYear() + 1 : start.getUTCFullYear();
  const nm = (start.getUTCMonth() + 1) % 12;
  const next = new Date(Date.UTC(ny, nm, startDay(ny, nm)));
  const end = addDays(next, -1);
  // Name the period after the month it mostly falls in.
  const label = monthStart > 15 ? next : start;
  return { start, end, days: daysBetween(start, next), label };
}

export function shiftPeriod(p: Period, n: number, monthStart = 1): Period {
  let cur = p;
  for (let i = 0; i < Math.abs(n); i++) cur = periodFor(n > 0 ? addDays(cur.end, 1) : addDays(cur.start, -1), monthStart);
  return cur;
}

export function inPeriod(d: Date, p: Period) {
  return d >= p.start && d <= p.end;
}

/** The next date a monthly item falls due on or after `from`. Day 31 means the last day in short months. */
export function nextDue(dayOfMonth: number, from: Date) {
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth();
  const here = new Date(Date.UTC(y, m, Math.min(dayOfMonth, daysInMonth(y, m))));
  if (here >= from) return here;
  const ny = m === 11 ? y + 1 : y;
  const nm = (m + 1) % 12;
  return new Date(Date.UTC(ny, nm, Math.min(dayOfMonth, daysInMonth(ny, nm))));
}

const tag = (locale: string) => (locale === "ms" ? "ms-MY" : "en-GB");

export function formatDay(d: Date, locale: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: "UTC", ...opts }).format(d);
}

export function formatMonth(d: Date, locale: string, withYear = true) {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: "UTC", month: "long", ...(withYear && { year: "numeric" }) }).format(d);
}
