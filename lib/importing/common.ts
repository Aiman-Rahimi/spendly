import type { KindName } from "@/lib/categories";
import { findCategory, scoreCategory, type Rule, type UserCategory } from "@/lib/parse";
import { ymd } from "@/lib/dates";

/** One row waiting for the user to check it before it is saved. */
export type Draft = {
  id: string;
  include: boolean;
  kind: KindName;
  amount: number;
  currency: string;
  categoryId: string;
  note: string;
  /** yyyy-mm-dd */
  date: string;
  /** Identifies the source line, so importing the same file twice adds nothing. */
  key?: string;
  /** The text this row was read from, to show when something looks off. */
  source?: string;
  /** This account already has it. */
  known?: boolean;
};

export type ImportCtx = {
  today: Date;
  currency: string;
  categories: UserCategory[];
  rules: Rule[];
};

let seq = 0;
export const draftId = () => `d${Date.now().toString(36)}${(seq++).toString(36)}`;

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, mac: 2, apr: 3, may: 4, mei: 4, jun: 5, jul: 6, aug: 7, ogo: 7, ogos: 7, sep: 8, sept: 8, oct: 9, okt: 9, nov: 10, dec: 11, dis: 11,
};

function valid(y: number, m: number, d: number) {
  if (m < 0 || m > 11 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m, d));
  return date.getUTCMonth() === m ? date : null;
}
const fullYear = (y: number) => (y < 100 ? 2000 + y : y);

/**
 * Finds a calendar date in a line of text. Day comes before month, as on
 * Malaysian receipts and statements; ISO dates (2026-12-18) are read as written.
 */
export function readDate(text: string, today?: Date): Date | null {
  let m = /\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(text);
  if (m) return valid(+m[1], +m[2] - 1, +m[3]);
  m = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/.exec(text);
  if (m) return valid(fullYear(+m[3]), +m[2] - 1, +m[1]);
  const thisYear = (today ?? new Date()).getUTCFullYear();
  for (const x of text.matchAll(/\b(\d{1,2})[\s-]*([a-z]{3,9})\.?(?:[\s,-]*(\d{4}|\d{2})\b)?/gi)) {
    const month = monthOf(x[2]);
    if (month !== null) return valid(x[3] ? fullYear(+x[3]) : thisYear, month, +x[1]);
  }
  for (const x of text.matchAll(/\b([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/gi)) {
    const month = monthOf(x[1]);
    if (month !== null) return valid(+x[3], month, +x[2]);
  }
  return null;
}

function monthOf(name: string) {
  const w = name.toLowerCase();
  const hit = MONTHS[w.slice(0, 4)] ?? MONTHS[w.slice(0, 3)];
  // "December", "Disember", "Mac": the rest of the word must still spell the month.
  if (hit === undefined) return null;
  const full = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december",
    "januari", "februari", "mac", "april", "mei", "jun", "julai", "ogos", "september", "oktober", "november", "disember"];
  return MONTHS[w] !== undefined || full.some((f) => f.startsWith(w) || w.startsWith(f)) ? hit : null;
}

/**
 * Reads a money figure: "1,234.50", "RM 12.90", "(45.00)", "-12.00", "12.00-",
 * "12.00 DR". Returns a signed number: debits and brackets are negative.
 */
export function readAmount(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;
  let sign = 1;
  if (/\bDR\b|\bD$/i.test(s)) sign = -1;
  s = s.replace(/\b(DR|CR)\b|\b[DC]$/gi, "");
  if (/^\(.*\)$/.test(s.trim())) sign = -1;
  if (/^\s*[-−–]/.test(s) || /[-−–]\s*$/.test(s)) sign = -1;
  s = s.replace(/[^\d.,]/g, "");
  if (!s) return null;
  // "1.234,50" (comma decimals) against "1,234.50".
  if (/,\d{2}$/.test(s) && !/\.\d{2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? sign * n : null;
}

const KEEP_UPPER = new Set(["KFC", "MRT", "LRT", "KTM", "TNB", "IWK", "KLCC", "KL", "JB", "PJ", "TNG", "BHP", "AEON", "IKEA", "H&M", "7-ELEVEN", "ATM", "IBG", "FPX", "SST", "KK", "UK", "US"]);
const SMALL = new Set(["TO", "OF", "AT", "IN", "ON", "BY", "FOR", "THE", "AND", "DI", "KE", "DAN"]);

/** "ZUS COFFEE - KLCC" → "Zus Coffee - KLCC". Leaves mixed-case text alone. */
export function tidyName(raw: string) {
  const s = raw.replace(/\s+/g, " ").trim();
  if (/[a-z]/.test(s)) return s;
  return s
    .split(" ")
    // Codes and sizes keep their capitals: KLCC, 400G, 30BJ, A-5XYZ.
    .map((w, i) =>
      KEEP_UPPER.has(w) || /\d/.test(w) ? w : i > 0 && SMALL.has(w) ? w.toLowerCase() : w.length <= 2 && /^[A-Z]+$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase(),
    )
    .join(" ");
}

/** Short, stable fingerprint of a source line (cyrb53). */
export function fingerprint(text: string) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export function categoryIdFor(key: string, ctx: ImportCtx) {
  return ctx.categories.find((c) => c.key === key)?.id ?? ctx.categories.find((c) => c.kind === "EXPENSE")?.id ?? "";
}

/** The best category for a payee or item, falling back to a given built-in one, then to Other. */
export function categorise(text: string, kind: KindName, ctx: ImportCtx, fallbackKey?: string) {
  const id = findCategory(text, kind, ctx.categories, ctx.rules);
  if (id) return id;
  return categoryIdFor(fallbackKey ?? (kind === "INCOME" ? "other_income" : "other"), ctx);
}

export { scoreCategory, ymd };
