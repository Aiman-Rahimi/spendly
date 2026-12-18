import { round } from "@/lib/money";
import { categorise, categoryIdFor, draftId, fingerprint, readAmount, readDate, scoreCategory, tidyName, ymd, type Draft, type ImportCtx } from "./common";

export type ReceiptItem = { id: string; name: string; amount: number; categoryId: string };

export type Receipt = {
  merchant: string;
  date: Date;
  currency: string;
  /** The printed total, when one was found. */
  total: number | null;
  items: ReceiptItem[];
  /** Total minus the items: tax, service charge, rounding and discounts that were not tied to an item. */
  extra: number;
  /** True when the items and the total are far apart, so something was probably misread. */
  doubtful: boolean;
};

// A price at the end of a line, optionally followed by a tax code ("SR", "Z", "T", "*").
const PRICE_END = /(?:RM\s*)?(-?\d{1,3}(?:,\d{3})*[.,]\d{2})\s*(-?)\s*(?:[A-Z]{1,2}|\*)?\s*$/;
const TOTAL = /\b(grand\s*total|total|jumlah|amount\s*due|balance\s*due|net\s*total|nett|to\s*pay)\b/i;
const NOT_TOTAL = /\b(sub\s*-?\s*total|subtotal|qty|quantity|items?|saving|saved|discount|diskaun|tax|sst|gst|cukai|excl|before)\b/i;
const SKIP = /\b(cash|tunai|change|baki|card|kad|visa|master(card)?|amex|debit|credit|e-?wallet|touch\s*'?n\s*go|tng|grabpay|boost|shopeepay|duitnow|paid|bayar|tendered|rounding|round(ing)?\s*adj|adj|sst|gst|tax|cukai|service\s*charge|svc|points?|mata|you\s*saved?|member|approval|auth|terminal|tid|mid|ref|invoice\s*no|receipt\s*no|tel|phone|fax|gst\s*reg|reg\s*no)\b/i;
const DISCOUNT = /\b(disc(ount)?|diskaun|promo|offer|less|voucher|baucar|rebate)\b/i;
const HEADER = /\b(tax\s*invoice|invoice|receipt|resit|official|welcome|selamat|thank|terima\s*kasih|cashier|juruwang|counter|kaunter|table|meja|order|pesanan|date|tarikh|time|masa)\b/i;
const COMPANY_JUNK = /\b(sdn\.?\s*bhd\.?|berhad|bhd|\(m\)|\(malaysia\)|enterprise|trading|resources|ent\.?)\b|\(?\d{5,}-?[a-z]?\)?|\bco\.?\s*reg.*$/gi;

function cleanItemName(raw: string) {
  return raw
    .replace(/^\s*\d{6,14}\s+/, "") // barcode
    .replace(/^\s*[A-Z]?\d{3,6}\s+(?=[A-Za-z])/, "") // item code
    .replace(/\b\d+\s*[xX@]\s*(RM\s*)?\d+[.,]\d{2}\b/, "") // "2 x 3.50"
    .replace(/^\s*\d+\s*[xX]\s+/, "") // "2x "
    .replace(/\s{2,}/g, " ")
    .replace(/[|_~=*]+/g, " ")
    .trim();
}

function guessMerchant(lines: string[]) {
  for (const line of lines.slice(0, 8)) {
    const letters = line.replace(/[^A-Za-z]/g, "");
    if (letters.length < 3 || HEADER.test(line) || /\d{2}[-/.]\d{2}/.test(line)) continue;
    // Address and phone lines are mostly digits and commas.
    if (/\b(jalan|jln|lorong|taman|tmn|no\.|lot|level|tingkat|floor|\d{5})\b/i.test(line)) continue;
    const name = line.replace(COMPANY_JUNK, "").replace(/[^\p{L}\d&'.\- ]/gu, " ").replace(/\s+/g, " ").trim();
    if (name.length >= 3) return tidyName(name);
  }
  return "";
}

/**
 * Reads the text OCR found on a receipt. Lines ending in a price become items;
 * the printed total is kept so the user can see if anything was missed.
 */
export function parseReceipt(text: string, ctx: ImportCtx): Receipt {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const merchant = guessMerchant(lines);
  const date = lines.map((l) => readDate(l, ctx.today)).find(Boolean) ?? ctx.today;
  const joined = lines.join(" ");
  const currency = /\bS\$|\bSGD\b/.test(joined) ? "SGD" : /\bRM\b|\bMYR\b/i.test(joined) ? "MYR" : ctx.currency;

  // The shop's category decides items that say nothing about themselves.
  const shopCat = merchant ? scoreCategory(merchant, "EXPENSE", ctx.categories, ctx.rules) : null;
  const fallback = shopCat?.id ?? categoryIdFor(/mart|store|kedai|runcit|grocer|market/i.test(merchant) ? "groceries" : "other", ctx);

  const totals: number[] = [];
  const items: ReceiptItem[] = [];
  let pendingName = "";
  let started = false;

  for (const line of lines) {
    const m = PRICE_END.exec(line);
    if (!m) {
      // A name on its own line, with the price on the next one.
      if (started && /[A-Za-z]{3}/.test(line) && !SKIP.test(line) && !HEADER.test(line)) pendingName = line;
      continue;
    }
    const read = readAmount(m[1]);
    if (read === null) continue;
    const price = m[2] ? -Math.abs(read) : read;
    const before = line.slice(0, m.index).trim();

    if (TOTAL.test(before) && !NOT_TOTAL.test(before)) {
      totals.push(Math.abs(price));
      pendingName = "";
      continue;
    }
    if (started && (DISCOUNT.test(before) || price < 0) && !TOTAL.test(before)) {
      const last = items[items.length - 1];
      if (last) last.amount = round(Math.max(0, last.amount - Math.abs(price)));
      continue;
    }
    if (SKIP.test(before) || NOT_TOTAL.test(before) || readDate(before)) {
      pendingName = "";
      continue;
    }
    // "2 @ 3.50" with no line total: multiply.
    const each = /^(.*?)\b(\d{1,3})\s*[@xX]\s*(?:RM\s*)?$/.exec(before);
    let amount = price;
    let name = before;
    if (each && +each[2] > 1 && +each[2] < 100) {
      amount = round(price * +each[2]);
      name = each[1];
    }
    name = cleanItemName(name);
    if (!/[A-Za-z]{2}/.test(name)) name = cleanItemName(pendingName);
    pendingName = "";
    if (!/[A-Za-z]{2}/.test(name) || amount <= 0) continue;
    started = true;
    const hit = scoreCategory(name, "EXPENSE", ctx.categories, ctx.rules);
    // A single weak word ("ayam", "milk") should not pull an item out of a grocery receipt.
    const categoryId = hit && hit.score >= 3 && !(fallback === categoryIdFor("groceries", ctx) && hit.id === categoryIdFor("food", ctx)) ? hit.id : fallback;
    items.push({ id: draftId(), name: tidyName(name), amount: round(amount), categoryId });
  }

  const sum = round(items.reduce((a, b) => a + b.amount, 0));
  // The printed total is usually the largest "total" line (after tax and rounding).
  const total = totals.length ? Math.max(...totals) : null;
  // Drop an item that is really the total, read without its label.
  if (total !== null && items.length > 1) {
    const i = items.findIndex((x) => Math.abs(x.amount - total) < 0.005 && Math.abs(sum - 2 * total) < 0.05);
    if (i >= 0) items.splice(i, 1);
  }
  const itemsSum = round(items.reduce((a, b) => a + b.amount, 0));
  const extra = total !== null ? round(total - itemsSum) : 0;
  const doubtful = total !== null ? Math.abs(extra) > Math.max(1, total * 0.12) : items.length === 0;
  return { merchant, date, currency, total, items, extra, doubtful };
}

/**
 * Turns a checked receipt into one transaction per category. Tax, service and
 * rounding are shared out by size, so the transactions add up to the total.
 */
export function receiptToDrafts(r: Receipt, ctx: ImportCtx): Draft[] {
  const groups = new Map<string, { amount: number; names: string[] }>();
  for (const it of r.items) {
    if (!(it.amount > 0)) continue;
    const g = groups.get(it.categoryId) ?? { amount: 0, names: [] };
    g.amount += it.amount;
    g.names.push(it.name);
    groups.set(it.categoryId, g);
  }
  const itemsSum = [...groups.values()].reduce((a, g) => a + g.amount, 0);
  const list = [...groups.entries()].sort((a, b) => b[1].amount - a[1].amount);
  let shared = 0;
  const shop = r.merchant || "Receipt";
  const drafts = list.map(([categoryId, g], i) => {
    let share = itemsSum > 0 ? round((r.extra * g.amount) / itemsSum) : 0;
    if (i === list.length - 1) share = round(r.extra - shared);
    shared += share;
    const names = g.names.slice(0, 3).join(", ") + (g.names.length > 3 ? ` +${g.names.length - 3}` : "");
    return {
      id: draftId(),
      include: true,
      kind: "EXPENSE" as const,
      amount: round(Math.max(0.01, g.amount + share)),
      currency: r.currency,
      categoryId,
      note: `${shop} · ${names}`.slice(0, 120),
      date: ymd(r.date),
      source: g.names.join("\n"),
    };
  });
  if (!drafts.length && r.total) {
    drafts.push({
      id: draftId(),
      include: true,
      kind: "EXPENSE",
      amount: r.total,
      currency: r.currency,
      categoryId: categorise(shop, "EXPENSE", ctx),
      note: shop,
      date: ymd(r.date),
      source: "",
    });
  }
  return drafts.map((d) => ({ ...d, key: `rc:${fingerprint(`${d.date}|${shop}|${d.categoryId}|${d.amount}`)}` }));
}
