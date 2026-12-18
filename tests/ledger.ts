import { fromYmd } from "@/lib/dates";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import type { Bill, Ledger, Tx } from "@/lib/finance";
import { makeSpeak } from "@/lib/speak";

export const cats = DEFAULT_CATEGORIES.map((c) => ({ id: `c-${c.key}`, key: c.key, name: c.key, kind: c.kind, icon: c.icon, color: c.color }));

let n = 0;
export function tx(date: string, cat: string, amount: number, note = cat, extra: Partial<Tx> = {}): Tx {
  const kind = cats.find((c) => c.key === cat)!.kind;
  return { id: `t${++n}`, kind, amount, original: amount, currency: "MYR", categoryId: `c-${cat}`, note, date: fromYmd(date), recurringId: null, ...extra };
}

export function bill(name: string, cat: string, amount: number, dayOfMonth: number, extra: Partial<Bill> = {}): Bill {
  const kind = cats.find((c) => c.key === cat)!.kind;
  return { id: `b-${name}`, kind, name, amount, original: amount, currency: "MYR", categoryId: `c-${cat}`, dayOfMonth, active: true, ...extra };
}

export function ledger(today: string, parts: Partial<Ledger> = {}): Ledger {
  return { currency: "MYR", monthStart: 1, today: fromYmd(today), txs: [], cats, bills: [], budgets: [], goals: [], ...parts };
}

export const en = makeSpeak("en", "MYR");
export const ms = makeSpeak("ms", "MYR");
