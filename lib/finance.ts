/**
 * Money maths on plain data. Everything here is pure, so the dashboard, the insights,
 * the assistant and the tests all read the same numbers.
 */
import { type KindName } from "./categories";

const FIXED_KEYS = ["housing", "bills"];
import { addDays, daysBetween, inPeriod, nextDue, periodFor, shiftPeriod, ymd, type Period } from "./dates";
import { sum } from "./money";

export type Tx = {
  id: string;
  kind: KindName;
  /** In the user's currency. */
  amount: number;
  /** As typed, in `currency`. */
  original: number;
  currency: string;
  categoryId: string;
  note: string;
  date: Date;
  recurringId: string | null;
};
export type Cat = { id: string; key: string | null; name: string; kind: KindName; icon: string; color: string };
export type Bill = {
  id: string;
  kind: KindName;
  name: string;
  /** In the user's currency, at today's rate. */
  amount: number;
  original: number;
  currency: string;
  categoryId: string;
  dayOfMonth: number;
  active: boolean;
};
export type BudgetRow = { categoryId: string; amount: number };
export type GoalRow = {
  id: string;
  name: string;
  target: number;
  saved: number;
  deadline: Date | null;
  color: string;
  icon: string;
  deposits: { amount: number; date: Date }[];
};

export type Ledger = {
  currency: string;
  monthStart: number;
  today: Date;
  txs: Tx[];
  cats: Cat[];
  bills: Bill[];
  budgets: BudgetRow[];
  goals: GoalRow[];
};

export function currentPeriod(l: Ledger) {
  return periodFor(l.today, l.monthStart);
}

export function txIn(l: Ledger, p: Period, kind?: KindName) {
  return l.txs.filter((t) => inPeriod(t.date, p) && (!kind || t.kind === kind));
}

export function isFlexible(l: Ledger, t: Tx) {
  if (t.kind !== "EXPENSE" || t.recurringId) return false;
  const key = l.cats.find((c) => c.id === t.categoryId)?.key;
  // Rent and utilities are owed, not chosen; everything else, including the user's own categories, is a choice.
  return !key || !(FIXED_KEYS as string[]).includes(key);
}

export function totals(l: Ledger, p: Period) {
  const list = txIn(l, p);
  const income = sum(list.filter((t) => t.kind === "INCOME").map((t) => t.amount));
  const expenses = list.filter((t) => t.kind === "EXPENSE");
  const expense = sum(expenses.map((t) => t.amount));
  const fixed = sum(expenses.filter((t) => t.recurringId).map((t) => t.amount));
  const byCategory = new Map<string, number>();
  for (const t of expenses) byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + t.amount);
  return { income, expense, fixed, flexible: expense - fixed, net: income - expense, byCategory, count: list.length };
}

/** Spending up to the same day of the period, so mid-month comparisons are fair. */
export function spentByDay(l: Ledger, p: Period, dayIndex: number) {
  const until = addDays(p.start, dayIndex);
  return sum(l.txs.filter((t) => t.kind === "EXPENSE" && t.date >= p.start && t.date <= until && t.date <= p.end).map((t) => t.amount));
}

/** Bills and income still to come before the period ends. */
export function upcoming(l: Ledger, p = currentPeriod(l)) {
  const out: { bill: Bill; due: Date }[] = [];
  for (const b of l.bills) {
    if (!b.active) continue;
    let due = nextDue(b.dayOfMonth, addDays(l.today, 1));
    while (due <= p.end) {
      const posted = l.txs.some((t) => t.recurringId === b.id && ymd(t.date) === ymd(due));
      if (!posted) out.push({ bill: b, due });
      due = nextDue(b.dayOfMonth, addDays(due, 1));
    }
  }
  return out.sort((a, b) => a.due.getTime() - b.due.getTime());
}

/** Bills in the next `days` days, crossing into next month if needed. */
export function dueSoon(l: Ledger, days = 14) {
  const until = addDays(l.today, days);
  const out: { bill: Bill; due: Date }[] = [];
  for (const b of l.bills) {
    if (!b.active) continue;
    const due = nextDue(b.dayOfMonth, addDays(l.today, 1));
    if (due <= until) out.push({ bill: b, due });
  }
  return out.sort((a, b) => a.due.getTime() - b.due.getTime());
}

/** Average flexible spending per day over the last `days` days. */
export function dailyBurn(l: Ledger, days = 42) {
  const from = addDays(l.today, -days + 1);
  const firstTx = l.txs.reduce<Date | null>((min, t) => (!min || t.date < min ? t.date : min), null);
  const span = firstTx ? Math.max(1, Math.min(days, daysBetween(firstTx, l.today) + 1)) : days;
  const list = l.txs.filter((t) => t.date >= from && t.date <= l.today && isFlexible(l, t));
  return sum(list.map((t) => t.amount)) / span;
}

/** What each goal needs per month to make its deadline. */
export function goalMonthlyNeed(g: GoalRow, today: Date) {
  const left = Math.max(0, g.target - g.saved);
  if (!g.deadline || left === 0) return 0;
  const months = Math.max(1, daysBetween(today, g.deadline) / 30.44);
  return left / months;
}

export function summary(l: Ledger) {
  const p = currentPeriod(l);
  const t = totals(l, p);
  const daysLeft = daysBetween(l.today, p.end) + 1;
  const elapsed = daysBetween(p.start, l.today) + 1;
  const coming = upcoming(l, p);
  const billsLeft = sum(coming.filter((c) => c.bill.kind === "EXPENSE").map((c) => c.bill.amount));
  const incomeLeft = sum(coming.filter((c) => c.bill.kind === "INCOME").map((c) => c.bill.amount));
  const savingsPlan = sum(l.goals.map((g) => goalMonthlyNeed(g, l.today)));
  const burn = dailyBurn(l);
  const expectedIncome = t.income + incomeLeft;
  // Today is still open, so it counts as a day left to spend.
  const projectedSpend = t.expense + billsLeft + burn * Math.max(0, daysLeft - 1);
  const projected = expectedIncome - projectedSpend;
  const safe = Math.max(0, expectedIncome - t.expense - billsLeft - savingsPlan);
  const last = totals(l, shiftPeriod(p, -1, l.monthStart));
  const lastSameDay = spentByDay(l, shiftPeriod(p, -1, l.monthStart), elapsed - 1);
  return {
    period: p,
    ...t,
    daysLeft,
    elapsed,
    billsLeft,
    incomeLeft,
    expectedIncome,
    savingsPlan,
    burn,
    projectedSpend,
    projected,
    safe,
    safePerDay: safe / daysLeft,
    savingsRate: expectedIncome > 0 ? (expectedIncome - projectedSpend) / expectedIncome : null,
    last,
    lastSameDay,
  };
}

/** Income and spending for the last `n` periods, oldest first. */
export function history(l: Ledger, n = 6) {
  const cur = currentPeriod(l);
  const out: { period: Period; income: number; expense: number; net: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const p = shiftPeriod(cur, -i, l.monthStart);
    const t = totals(l, p);
    out.push({ period: p, income: t.income, expense: t.expense, net: t.net });
  }
  return out;
}

/** Running spend through this period against last period, with a forecast to month end. */
export function cumulative(l: Ledger) {
  const p = currentPeriod(l);
  const prev = shiftPeriod(p, -1, l.monthStart);
  const s = summary(l);
  const bills = upcoming(l, p).filter((c) => c.bill.kind === "EXPENSE");
  const rows: { day: number; date: string; actual: number | null; last: number | null; forecast: number | null }[] = [];
  let run = 0;
  let prevRun = 0;
  let fc = 0;
  for (let i = 0; i < p.days; i++) {
    const d = addDays(p.start, i);
    const pd = addDays(prev.start, i);
    if (pd <= prev.end) prevRun += sum(l.txs.filter((t) => t.kind === "EXPENSE" && ymd(t.date) === ymd(pd)).map((t) => t.amount));
    const past = d <= l.today;
    if (past) run += sum(l.txs.filter((t) => t.kind === "EXPENSE" && ymd(t.date) === ymd(d)).map((t) => t.amount));
    if (d.getTime() === l.today.getTime()) fc = run;
    else if (!past) fc += s.burn + sum(bills.filter((b) => ymd(b.due) === ymd(d)).map((b) => b.bill.amount));
    rows.push({
      day: i + 1,
      date: ymd(d),
      actual: past ? run : null,
      last: pd <= prev.end ? prevRun : null,
      forecast: d >= l.today ? fc : null,
    });
  }
  return rows;
}

export function budgetStatus(l: Ledger) {
  const p = currentPeriod(l);
  const t = totals(l, p);
  const s = summary(l);
  const out = l.budgets.map((b) => {
    const cat = l.cats.find((c) => c.id === b.categoryId)!;
    const spent = t.byCategory.get(b.categoryId) ?? 0;
    const pace = spent / s.elapsed;
    const billsHere = sum(upcoming(l, p).filter((u) => u.bill.categoryId === b.categoryId && u.bill.kind === "EXPENSE").map((u) => u.bill.amount));
    const projected = spent + billsHere + pace * Math.max(0, s.daysLeft - 1);
    let overOn: Date | null = null;
    if (spent > b.amount) overOn = null;
    else if (projected > b.amount && pace > 0) {
      const d = Math.ceil((b.amount - spent) / pace);
      overOn = addDays(l.today, Math.max(1, d));
      if (overOn > p.end) overOn = null;
    }
    return {
      category: cat,
      limit: b.amount,
      spent,
      left: b.amount - spent,
      pct: b.amount > 0 ? spent / b.amount : 0,
      projected,
      overOn,
      state: spent > b.amount ? "over" : projected > b.amount ? "risk" : spent / b.amount > s.elapsed / s.period.days + 0.1 ? "watch" : "ok",
    } as const;
  });
  return out.sort((a, b) => b.pct - a.pct);
}

/** Daily spending for the last `weeks` weeks, Monday-first grid. */
export function heatmap(l: Ledger, weeks = 18) {
  const dow = (l.today.getUTCDay() + 6) % 7;
  const start = addDays(l.today, -(weeks - 1) * 7 - dow);
  const days: { date: string; value: number; future: boolean }[] = [];
  const byDay = new Map<string, number>();
  for (const t of l.txs) if (t.kind === "EXPENSE" && !t.recurringId) byDay.set(ymd(t.date), (byDay.get(ymd(t.date)) ?? 0) + t.amount);
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i);
    days.push({ date: ymd(d), value: byDay.get(ymd(d)) ?? 0, future: d > l.today });
  }
  return days;
}

export function goalEta(g: GoalRow, today: Date) {
  const left = Math.max(0, g.target - g.saved);
  if (left === 0) return { done: true as const, monthly: 0, eta: null, onTrack: true };
  const since = addDays(today, -90);
  const recent = sum(g.deposits.filter((d) => d.date >= since).map((d) => d.amount));
  const monthly = recent / 3;
  const eta = monthly > 0 ? addDays(today, Math.ceil((left / monthly) * 30.44)) : null;
  const onTrack = !g.deadline || (eta !== null && eta <= g.deadline);
  return { done: false as const, monthly, eta, onTrack };
}

export function catOf(l: Ledger, id: string) {
  return l.cats.find((c) => c.id === id);
}
