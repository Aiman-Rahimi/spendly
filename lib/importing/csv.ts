import { isCurrency } from "@/lib/money";
import { categorise, draftId, fingerprint, readAmount, readDate, tidyName, ymd, type Draft, type ImportCtx } from "./common";

/** Splits CSV text into rows. Handles quotes, doubled quotes, and comma, semicolon or tab separators. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLines = src.split(/\r?\n/).slice(0, 20).join("\n");
  const count = (ch: string) => (firstLines.match(new RegExp(`\\${ch}`, "g")) ?? []).length;
  const sep = [",", ";", "\t"].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (ch === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

export type Mapping = {
  header: number;
  date: number;
  note: number;
  /** One signed amount column... */
  amount: number;
  /** ...or separate money-out and money-in columns. */
  debit: number;
  credit: number;
  /** Optional "income"/"expense" or "DR"/"CR" column. */
  type: number;
  currency: number;
  category: number;
};

const H = {
  date: /^(transaction\s*)?date$|^tarikh|^date|posting\s*date|trans(action)?\.?\s*date|value\s*date/i,
  note: /desc|description|details|particular|keterangan|butiran|narrative|transaction$|merchant|payee|note|remark|catatan|reference\s*1|beneficiary/i,
  amount: /^amount$|^amaun$|^jumlah$|^amount\s*\(|^value$|^transaction\s*amount|^amount_?$/i,
  debit: /debit|withdrawal|pengeluaran|keluar|money\s*out|paid\s*out|^dr$/i,
  credit: /credit|deposit|kemasukan|masuk|money\s*in|paid\s*in|^cr$/i,
  type: /^type$|^kind$|^jenis$|^dr\/cr$|^cr\/dr$|^d\/c$/i,
  currency: /^currency$|^mata\s*wang$|^ccy$/i,
  category: /^category$|^kategori$/i,
};

/** Finds the header row (banks put account details above it) and which column holds what. */
export function guessMapping(rows: string[][]): Mapping {
  const none: Mapping = { header: -1, date: -1, note: -1, amount: -1, debit: -1, credit: -1, type: -1, currency: -1, category: -1 };
  for (let r = 0; r < Math.min(rows.length, 25); r++) {
    const cells = rows[r];
    const find = (re: RegExp, skip: number[] = []) => cells.findIndex((c, i) => !skip.includes(i) && re.test(c.trim()));
    const date = find(H.date);
    if (date < 0) continue;
    const amount = find(H.amount);
    const debit = find(H.debit);
    const credit = find(H.credit, [debit]);
    if (amount < 0 && debit < 0 && credit < 0) continue;
    // Spendly's own export has amount_myr after amount: use the paid amount.
    const note = find(H.note, [date, amount, debit, credit]);
    return { header: r, date, note, amount, debit, credit, type: find(H.type), currency: find(H.currency), category: find(H.category) };
  }
  // No header: guess from what the cells look like.
  const sample = rows.slice(0, 30);
  const width = Math.max(0, ...sample.map((r) => r.length));
  const share = (col: number, test: (s: string) => boolean) => sample.filter((r) => r[col] !== undefined && test(r[col])).length / Math.max(1, sample.length);
  const cols = [...Array(width).keys()];
  const date = cols.find((c) => share(c, (s) => Boolean(readDate(s))) > 0.6) ?? -1;
  const amount = cols.filter((c) => c !== date).find((c) => share(c, (s) => /^[-(]?\s*(RM)?\s*[\d,]+\.\d{2}\)?\s*(DR|CR)?$/i.test(s)) > 0.6) ?? -1;
  const note = cols.filter((c) => c !== date && c !== amount).sort((a, b) => share(b, (s) => /[A-Za-z]{3}/.test(s)) - share(a, (s) => /[A-Za-z]{3}/.test(s)))[0] ?? -1;
  return { ...none, date, amount, note };
}

const SKIP_ROW = /opening\s*balance|closing\s*balance|baki\s*(awal|akhir|bawa)|balance\s*(b\/f|c\/f|brought|carried)|^total|jumlah\s*besar|beginning\s*balance|ending\s*balance/i;

/**
 * Turns statement rows into drafts. In a single amount column, negative means
 * money out; if every amount is positive and nothing says otherwise, they are
 * taken as spending (a card statement), and each row can be flipped.
 */
export function csvToDrafts(rows: string[][], map: Mapping, ctx: ImportCtx): Draft[] {
  const body = rows.slice(map.header + 1);
  const anyNegative = map.amount >= 0 && body.some((r) => (readAmount(r[map.amount] ?? "") ?? 0) < 0);
  const out: Draft[] = [];
  // Two identical rows (two RM5 coffees on one day) are both real: number repeats.
  const seen = new Map<string, number>();
  for (const r of body) {
    const line = r.join(" ");
    if (SKIP_ROW.test(line)) continue;
    const date = map.date >= 0 ? readDate(r[map.date] ?? "", ctx.today) : null;
    if (!date) continue;

    let amount: number | null = null;
    let incoming = false;
    if (map.debit >= 0 || map.credit >= 0) {
      const out_ = map.debit >= 0 ? Math.abs(readAmount(r[map.debit] ?? "") ?? 0) : 0;
      const in_ = map.credit >= 0 ? Math.abs(readAmount(r[map.credit] ?? "") ?? 0) : 0;
      if (out_ > 0) amount = out_;
      else if (in_ > 0) {
        amount = in_;
        incoming = true;
      }
    } else if (map.amount >= 0) {
      const v = readAmount(r[map.amount] ?? "");
      if (v !== null && v !== 0) {
        amount = Math.abs(v);
        incoming = anyNegative ? v > 0 : false;
        if (/\bCR\b/i.test(r[map.amount] ?? "")) incoming = true;
      }
    }
    if (!amount) continue;
    if (map.type >= 0) {
      const t = (r[map.type] ?? "").toLowerCase();
      if (/income|credit|^cr$|masuk|pendapatan/.test(t)) incoming = true;
      if (/expense|debit|^dr$|keluar|perbelanjaan/.test(t)) incoming = false;
    }

    const kind = incoming ? "INCOME" : "EXPENSE";
    const rawNote = map.note >= 0 ? r[map.note] ?? "" : "";
    const note = tidyName(rawNote.replace(/\s+/g, " ")).slice(0, 120);
    const named = map.category >= 0 ? ctx.categories.find((c) => c.kind === kind && c.name.toLowerCase() === (r[map.category] ?? "").trim().toLowerCase()) : undefined;
    const cur = map.currency >= 0 ? (r[map.currency] ?? "").trim().toUpperCase() : "";
    out.push({
      id: draftId(),
      include: true,
      kind,
      amount,
      currency: isCurrency(cur) ? cur : ctx.currency,
      categoryId: named?.id ?? categorise(rawNote, kind, ctx),
      note,
      date: ymd(date),
      key: (() => {
        const base = fingerprint(`${ymd(date)}|${kind}|${amount.toFixed(2)}|${rawNote.trim().toLowerCase()}`);
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        return `csv:${base}${n > 1 ? `#${n}` : ""}`;
      })(),
      source: line,
    });
  }
  return out;
}
