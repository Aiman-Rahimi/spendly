/**
 * Quick add: turns "nasi lemak 8.50 semalam" or "Netflix $15.49 monthly" into a transaction.
 * Runs on plain rules (no network, no model), so it works offline and in the browser too.
 */
import { DEFAULT_CATEGORIES, INCOME_WORDS, KEYWORDS, type KindName } from "./categories";
import { addDays, daysInMonth } from "./dates";

export type SpanType = "amount" | "date" | "category" | "recurring" | "kind";
export type Span = { start: number; end: number; type: SpanType };

export type UserCategory = { id: string; key: string | null; name: string; kind: KindName };
export type Rule = { keyword: string; categoryId: string };

export type ParseResult = {
  kind: KindName;
  amount: number | null;
  currency: string;
  /** Built-in category key, when the match is a built-in one. */
  categoryKey: string | null;
  /** The user's own category id, when categories were given. */
  categoryId: string | null;
  note: string;
  date: Date;
  recurring: boolean;
  /** 0 to 1: how sure the parser is about the whole line. */
  confidence: number;
  spans: Span[];
  /** Which word decided the category, for "Matched 'grab'". */
  matchedBy: string | null;
};

type Options = {
  today: Date;
  currency: string;
  categories?: UserCategory[];
  rules?: Rule[];
};

const CURRENCY_WORDS: Record<string, string> = {
  rm: "MYR", myr: "MYR", ringgit: "MYR",
  "s$": "SGD", sgd: "SGD",
  "$": "USD", "us$": "USD", usd: "USD", dollar: "USD", dollars: "USD",
  "a$": "AUD", aud: "AUD",
  "hk$": "HKD", hkd: "HKD",
  "€": "EUR", eur: "EUR", euro: "EUR", euros: "EUR",
  "£": "GBP", gbp: "GBP", pound: "GBP", pounds: "GBP",
  "¥": "JPY", jpy: "JPY", yen: "JPY",
  "cn¥": "CNY", rmb: "CNY", cny: "CNY", yuan: "CNY",
  "₩": "KRW", krw: "KRW", won: "KRW",
  "฿": "THB", thb: "THB", baht: "THB",
  rp: "IDR", idr: "IDR", rupiah: "IDR",
  "₱": "PHP", php: "PHP", peso: "PHP", pesos: "PHP",
  "₹": "INR", inr: "INR", rupee: "INR", rupees: "INR",
};
const DOLLAR_LANDS = ["USD", "SGD", "AUD", "HKD"];

const PREFIX = "(?:rm|myr|s\\$|sgd|us\\$|usd|a\\$|aud|hk\\$|hkd|cn¥|rmb|cny|\\$|€|eur|£|gbp|¥|jpy|₩|krw|฿|thb|rp|idr|₱|php|₹|inr)";
const SUFFIX = "(?:rm|myr|ringgit|sgd|usd|dollars?|aud|hkd|cny|rmb|yuan|eur|euros?|gbp|pounds?|jpy|yen|krw|won|thb|baht|idr|rupiah|php|pesos?|inr|rupees?)";
const NUMBER = "(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:[.,]\\d{1,2})?)";
const AMOUNT_RE = new RegExp(
  `(?<![\\p{L}\\d])([+-])?\\s?(${PREFIX})?\\s?${NUMBER}(k)?(?:\\s?(${SUFFIX}))?(?![\\p{L}\\d])`,
  "giu",
);

const WEEKDAYS: Record<string, number> = {
  sunday: 0, sun: 0, ahad: 0, minggu: 0,
  monday: 1, mon: 1, isnin: 1,
  tuesday: 2, tue: 2, tues: 2, selasa: 2,
  wednesday: 3, wed: 3, rabu: 3,
  thursday: 4, thu: 4, thurs: 4, khamis: 4,
  friday: 5, fri: 5, jumaat: 5, jumat: 5,
  saturday: 6, sat: 6, sabtu: 6,
};
const MONTHS: Record<string, number> = {
  jan: 0, january: 0, januari: 0, feb: 1, february: 1, februari: 1, mar: 2, march: 2, mac: 2, apr: 3, april: 3,
  may: 4, mei: 4, jun: 5, june: 5, jul: 6, july: 6, julai: 6, aug: 7, august: 7, ogos: 7, ogo: 7,
  sep: 8, sept: 8, september: 8, oct: 9, october: 9, okt: 9, oktober: 9, nov: 10, november: 10, dec: 11, december: 11, dis: 11, disember: 11,
};
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");
const WEEKDAY_RE = Object.keys(WEEKDAYS).sort((a, b) => b.length - a.length).join("|");

const RECURRING_RE = /(?<![\p{L}])(monthly|every month|each month|per month|a month|\/\s?mo(?:nth)?|bulanan|setiap bulan|tiap[- ]tiap bulan|tiap bulan|sebulan|subscription|langganan)(?![\p{L}])/iu;

/** Words that carry no meaning for the note. */
const FILLER = new Set([
  "for", "at", "on", "in", "to", "from", "the", "a", "an", "of", "paid", "pay", "spent", "spend", "bought", "buy", "got",
  "untuk", "utk", "kat", "dekat", "dkt", "di", "ke", "beli", "bayar", "byr", "belanja", "dapat", "dpt", "terima", "dengan", "dgn", "pada", "yang", "yg",
]);

const WORD_EDGE = (w: string) => new RegExp(`(?<![\\p{L}\\d])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "iu");

type Hit = { start: number; end: number };

function blank(text: string, hit: Hit) {
  return text.slice(0, hit.start) + " ".repeat(hit.end - hit.start) + text.slice(hit.end);
}

function findDate(text: string, today: Date): { date: Date; hit: Hit } | null {
  const lower = text.toLowerCase();
  const tryRe = (re: RegExp, make: (m: RegExpExecArray) => Date | null) => {
    const m = re.exec(lower);
    if (!m) return null;
    const date = make(m);
    return date ? { date, hit: { start: m.index, end: m.index + m[0].length } } : null;
  };
  const y = today.getUTCFullYear();
  const inPast = (d: Date) => (d > today ? new Date(Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), d.getUTCDate())) : d);
  const safeDate = (yy: number, mm: number, dd: number) =>
    mm >= 0 && mm < 12 && dd >= 1 && dd <= daysInMonth(yy, mm) ? new Date(Date.UTC(yy, mm, dd)) : null;

  return (
    tryRe(/(?<![\p{L}])(today|tonight|this morning|hari ni|harini|hari ini|pagi tadi|tadi)(?![\p{L}])/u, () => today) ??
    tryRe(/(?<![\p{L}])(the day before yesterday|kelmarin|semalam dulu)(?![\p{L}])/u, () => addDays(today, -2)) ??
    tryRe(/(?<![\p{L}])(yesterday|ytd|semalam|smlm|last night|malam tadi)(?![\p{L}])/u, () => addDays(today, -1)) ??
    tryRe(/(?<![\p{L}\d])(\d{1,2})\s?(days?|hari)\s?(ago|lepas|lalu|yang lalu)(?![\p{L}])/u, (m) => addDays(today, -Number(m[1]))) ??
    tryRe(/(?<![\p{L}\d])(\d{1,2})\s?(weeks?|minggu)\s?(ago|lepas|lalu)(?![\p{L}])/u, (m) => addDays(today, -7 * Number(m[1]))) ??
    tryRe(/(?<![\p{L}])(last week|minggu lepas|minggu lalu)(?![\p{L}])/u, () => addDays(today, -7)) ??
    tryRe(new RegExp(`(?<![\\p{L}])(?:(last|on|hari)\\s)?(${WEEKDAY_RE})(?:\\s(lepas|lalu))?(?![\\p{L}])`, "u"), (m) => {
      const want = WEEKDAYS[m[2]];
      let back = (today.getUTCDay() - want + 7) % 7;
      if (back === 0 && (m[1] === "last" || m[3])) back = 7;
      return addDays(today, -back);
    }) ??
    tryRe(/(?<![\d.,])(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?(?![\d.,\p{L}])/u, (m) => {
      // Day first, as written in Malaysia, the UK and most of the world.
      const yy = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : y;
      const d = safeDate(yy, Number(m[2]) - 1, Number(m[1]));
      return d && (m[3] ? d : inPast(d));
    }) ??
    tryRe(new RegExp(`(?<![\\p{L}\\d])(\\d{1,2})(?:st|nd|rd|th|hb)?\\s(${MONTH_RE})(?![\\p{L}])`, "u"), (m) => {
      const d = safeDate(y, MONTHS[m[2]], Number(m[1]));
      return d && inPast(d);
    }) ??
    tryRe(new RegExp(`(?<![\\p{L}])(${MONTH_RE})\\s(\\d{1,2})(?:st|nd|rd|th)?(?![\\p{L}\\d])`, "u"), (m) => {
      const d = safeDate(y, MONTHS[m[1]], Number(m[2]));
      return d && inPast(d);
    })
  );
}

function findAmount(text: string, base: string) {
  type Cand = { value: number; currency: string | null; hit: Hit; score: number; sign: string | undefined };
  const cands: Cand[] = [];
  for (const m of text.matchAll(AMOUNT_RE)) {
    const [whole, sign, pre, rawNum, k, post] = m;
    let num = rawNum;
    // "8,50" is eight and a half; "4,500" is four thousand five hundred.
    if (/^\d+,\d{1,2}$/.test(num)) num = num.replace(",", ".");
    else num = num.replace(/,/g, "");
    let value = Number(num);
    if (!Number.isFinite(value)) continue;
    if (k) value *= 1000;
    const word = (pre ?? post)?.toLowerCase();
    let currency = word ? CURRENCY_WORDS[word] ?? null : null;
    if (word === "$" && DOLLAR_LANDS.includes(base)) currency = base;
    const start = m.index! + whole.length - whole.trimStart().length;
    const after = text.slice(m.index! + whole.length).toLowerCase();
    let score = 0;
    if (currency) score += 4;
    if (/[.,]\d{1,2}$/.test(rawNum) || k) score += 1;
    if (sign) score += 1;
    // "99 speedmart", "7 eleven", "2 pax": a number that belongs to a name or a count.
    if (/^\s?(speedmart|eleven|-eleven|pax|orang|people|ppl|x\b|kali|times|pcs|biji|items?)/.test(after)) score -= 5;
    if (value === 0) score -= 5;
    cands.push({ value, currency, hit: { start, end: m.index! + whole.length }, score, sign });
  }
  if (!cands.length) return null;
  // Best score wins; on a tie the later number, since people type the price last.
  cands.sort((a, b) => b.score - a.score || b.hit.start - a.hit.start);
  const best = cands[0];
  return best.score < -2 ? null : best;
}

function scoreCategories(text: string, kind: KindName, opts: Options) {
  const lower = ` ${text.toLowerCase()} `;
  const scores = new Map<string, { score: number; word: string; hit: Hit }>();
  const bump = (id: string, weight: number, word: string) => {
    const re = WORD_EDGE(word);
    const m = re.exec(lower);
    if (!m) return;
    const cur = scores.get(id);
    const hit = { start: m.index - 1, end: m.index - 1 + m[0].length };
    if (!cur) scores.set(id, { score: weight, word, hit });
    else {
      cur.score += weight;
      // Remember the strongest (then longest) word as the one that decided it.
      if (weight > 2 && word.length > cur.word.length) Object.assign(cur, { word, hit });
    }
  };

  const cats = opts.categories;
  const idFor = (key: string) => (cats ? cats.find((c) => c.key === key)?.id : key);

  for (const c of DEFAULT_CATEGORIES) {
    if (c.kind !== kind) continue;
    const id = idFor(c.key);
    if (!id) continue;
    for (const [word, weight] of Object.entries(KEYWORDS[c.key])) bump(id, weight, word);
  }
  if (cats) {
    for (const c of cats) if (c.kind === kind && !c.key) bump(c.id, 3, c.name);
  }
  for (const r of opts.rules ?? []) {
    const c = cats?.find((x) => x.id === r.categoryId);
    if (c && c.kind === kind) bump(r.categoryId, 6, r.keyword);
  }
  let best: { id: string; score: number; word: string; hit: Hit } | null = null;
  for (const [id, s] of scores) if (!best || s.score > best.score) best = { id, ...s };
  return best;
}

function tidyNote(text: string) {
  const words = text
    .replace(/[+]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[,.;:!?()\-]+|[,.;:!?()\-]+$/g, ""))
    .filter(Boolean);
  while (words.length && FILLER.has(words[0].toLowerCase())) words.shift();
  while (words.length && FILLER.has(words[words.length - 1].toLowerCase())) words.pop();
  const note = words.join(" ");
  return note ? note[0].toUpperCase() + note.slice(1) : "";
}

export function parseQuickAdd(input: string, opts: Options): ParseResult {
  const text = input.slice(0, 200);
  const spans: Span[] = [];
  let work = text;

  const rec = RECURRING_RE.exec(work);
  if (rec) {
    spans.push({ start: rec.index, end: rec.index + rec[0].length, type: "recurring" });
    // "subscription" is also a category hint, so leave it in the text for scoring.
    if (!/subscription|langganan/i.test(rec[0])) work = blank(work, { start: rec.index, end: rec.index + rec[0].length });
  }

  const dated = findDate(work, opts.today);
  if (dated) {
    spans.push({ ...dated.hit, type: "date" });
    work = blank(work, dated.hit);
  }

  const amt = findAmount(work, opts.currency);
  if (amt) {
    spans.push({ ...amt.hit, type: "amount" });
    work = blank(work, amt.hit);
  }

  const lower = work.toLowerCase();
  let kind: KindName = "EXPENSE";
  if (amt?.sign === "+") kind = "INCOME";
  else if (amt?.sign !== "-") {
    for (const w of INCOME_WORDS) {
      const m = WORD_EDGE(w).exec(lower);
      if (m) {
        kind = "INCOME";
        spans.push({ start: m.index, end: m.index + m[0].length, type: "kind" });
        break;
      }
    }
  }

  const cat = scoreCategories(work, kind, opts);
  if (cat) spans.push({ ...cat.hit, type: "category" });

  let categoryKey: string | null = null;
  let categoryId: string | null = null;
  if (cat) {
    if (opts.categories) {
      categoryId = cat.id;
      categoryKey = opts.categories.find((c) => c.id === cat.id)?.key ?? null;
    } else categoryKey = cat.id;
  }

  const note = tidyNote(work.replace(/\s+/g, " ").trim());
  const confidence = Math.min(1, (amt ? 0.5 : 0) + (cat ? Math.min(0.4, 0.15 * cat.score) : 0) + (note ? 0.1 : 0));

  // Spans overlap only if a word was read twice; keep the first claim.
  spans.sort((a, b) => a.start - b.start);
  const clean: Span[] = [];
  for (const s of spans) if (!clean.length || s.start >= clean[clean.length - 1].end) clean.push(s);

  return {
    kind,
    amount: amt ? amt.value : null,
    currency: amt?.currency ?? opts.currency,
    categoryKey,
    categoryId,
    note,
    date: dated?.date ?? opts.today,
    recurring: Boolean(rec),
    confidence,
    spans: clean,
    matchedBy: cat?.word ?? null,
  };
}

/** The word to learn from when the user corrects a category: "Grab to airport" learns "grab". */
export function ruleKeyword(note: string) {
  const words = note
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\d&'-]/gu, ""))
    .filter((w) => w.length >= 3 && !FILLER.has(w) && !/^\d+$/.test(w));
  return words[0] ?? null;
}

/** The category a piece of text points to, for the assistant's questions. */
export function findCategory(text: string, kind: KindName, categories?: UserCategory[], rules?: Rule[]) {
  const hit = scoreCategories(text, kind, { today: new Date(0), currency: "MYR", categories, rules });
  return hit ? hit.id : null;
}

/** Like findCategory, with how strongly the text pointed there. */
export function scoreCategory(text: string, kind: KindName, categories?: UserCategory[], rules?: Rule[]) {
  const hit = scoreCategories(text, kind, { today: new Date(0), currency: "MYR", categories, rules });
  return hit ? { id: hit.id, score: hit.score } : null;
}
