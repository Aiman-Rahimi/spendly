/**
 * Insights: short notes worked out from the user's own transactions with plain rules.
 * Nothing leaves the server and no model is involved, so every number can be traced back.
 */
import { addDays, daysBetween, inPeriod, shiftPeriod, ymd } from "./dates";
import { budgetStatus, catOf, currentPeriod, dueSoon, goalEta, isFlexible, summary, totals, type Cat, type Ledger, type Tx } from "./finance";
import { sum } from "./money";
import type { Key } from "./i18n";

export type Speak = {
  t: (k: Key, v?: Record<string, string | number>) => string;
  money: (n: number, opts?: { compact?: boolean; sign?: boolean }) => string;
  pct: (n: number) => string;
  day: (d: Date) => string;
  cat: (c: Cat) => string;
};

export type Insight = {
  id: string;
  tone: "good" | "warn" | "info";
  icon: string;
  title: string;
  body: string;
  /** Higher is shown first. */
  score: number;
  href?: string;
  /** Category colour, for the card accent. */
  color?: string;
};

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** "Spotify Premium" and "spotify" are the same merchant. */
export const merchantKey = (note: string) =>
  note
    .toLowerCase()
    .replace(/[^\p{L}\d ]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !/^\d+$/.test(w))
    .slice(0, 1)
    .join(" ");

const COFFEE = /\b(coffee|kopi|latte|cappuccino|americano|mocha|starbucks|zus|tealive|chagee|boba|bubble tea|teh tarik)\b/i;

export function subscriptionsFound(l: Ledger) {
  const since = addDays(l.today, -125);
  const groups = new Map<string, Tx[]>();
  for (const t of l.txs) {
    if (t.kind !== "EXPENSE" || t.recurringId || t.date < since) continue;
    const k = merchantKey(t.note);
    if (!k) continue;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const billNames = l.bills.map((b) => merchantKey(b.name));
  const out: { key: string; note: string; amount: number; months: number; categoryId: string; dayOfMonth: number }[] = [];
  for (const [k, list] of groups) {
    if (billNames.includes(k)) continue;
    const months = new Set(list.map((t) => ymd(t.date).slice(0, 7)));
    if (months.size < 3 || list.length > months.size + 1) continue;
    const m = median(list.map((t) => t.amount));
    if (!list.every((t) => Math.abs(t.amount - m) <= m * 0.15)) continue;
    const latest = list.reduce((a, b) => (a.date > b.date ? a : b));
    out.push({ key: k, note: latest.note, amount: latest.amount, months: months.size, categoryId: latest.categoryId, dayOfMonth: latest.date.getUTCDate() });
  }
  return out.sort((a, b) => b.amount - a.amount);
}

export function insights(l: Ledger, s: Speak): Insight[] {
  const out: Insight[] = [];
  const p = currentPeriod(l);
  const sm = summary(l);
  const t = totals(l, p);
  const avgMonthSpend = (() => {
    const xs = [1, 2, 3].map((i) => totals(l, shiftPeriod(p, -i, l.monthStart)).expense).filter((x) => x > 0);
    return xs.length ? sum(xs) / xs.length : 0;
  })();
  const noticeable = Math.max(avgMonthSpend * 0.03, 1);

  // 1. Pace against the same day last month.
  if (sm.lastSameDay > 0 && sm.elapsed >= 3) {
    const diff = (sm.expense - sm.lastSameDay) / sm.lastSameDay;
    if (Math.abs(diff) >= 0.05) {
      const less = diff < 0;
      out.push({
        id: "pace",
        tone: less ? "good" : diff > 0.2 ? "warn" : "info",
        icon: less ? "trend-down" : "trend-up",
        title: s.t(less ? "ins.pace.less" : "ins.pace.more", { pct: s.pct(Math.abs(diff)) }),
        body: s.t("ins.pace.body", { now: s.money(sm.expense), then: s.money(sm.lastSameDay), day: sm.elapsed }),
        score: 50 + Math.min(30, Math.abs(diff) * 60),
      });
    }
  }

  // 2. Budgets heading over.
  for (const b of budgetStatus(l)) {
    if (b.state === "over") {
      out.push({
        id: `over-${b.category.id}`,
        tone: "warn",
        icon: "alert",
        title: s.t("ins.over.title", { cat: s.cat(b.category), amt: s.money(b.spent - b.limit) }),
        body: s.t("ins.over.body", { spent: s.money(b.spent), limit: s.money(b.limit) }),
        score: 90,
        href: "/budgets",
        color: b.category.color,
      });
    } else if (b.state === "risk") {
      out.push({
        id: `risk-${b.category.id}`,
        tone: "warn",
        icon: "gauge",
        title: s.t("ins.risk.title", { cat: s.cat(b.category), amt: s.money(b.projected - b.limit) }),
        body: b.overOn
          ? s.t("ins.risk.body.date", { date: s.day(b.overOn), perDay: s.money(Math.max(0, b.left) / sm.daysLeft) })
          : s.t("ins.risk.body", { perDay: s.money(Math.max(0, b.left) / sm.daysLeft) }),
        score: 80,
        href: "/budgets",
        color: b.category.color,
      });
    }
  }

  // 3. A category well above its usual level. Only everyday spending: rent landing on the 1st is not a spike.
  const flexBy = (pp: typeof p) => {
    const m = new Map<string, number>();
    for (const x of l.txs) if (inPeriod(x.date, pp) && isFlexible(l, x)) m.set(x.categoryId, (m.get(x.categoryId) ?? 0) + x.amount);
    return m;
  };
  for (const [catId, spent] of flexBy(p)) {
    const prev = [1, 2, 3].map((i) => flexBy(shiftPeriod(p, -i, l.monthStart)).get(catId) ?? 0);
    const usual = sum(prev) / 3;
    if (usual <= 0) continue;
    const expected = usual * (sm.elapsed / p.days);
    if (spent > expected * 1.5 && spent - expected > noticeable) {
      const c = catOf(l, catId)!;
      out.push({
        id: `spike-${catId}`,
        tone: "warn",
        icon: "flame",
        title: s.t("ins.spike.title", { cat: s.cat(c), x: (spent / Math.max(expected, 1)).toFixed(1) }),
        body: s.t("ins.spike.body", { spent: s.money(spent), usual: s.money(expected) }),
        score: 60 + Math.min(20, spent / Math.max(expected, 1)),
        href: `/transactions?cat=${catId}`,
        color: c.color,
      });
    }
  }

  // 4. One payment much bigger than usual for its category.
  const recent = l.txs.filter((x) => x.kind === "EXPENSE" && !x.recurringId && x.date > addDays(l.today, -10));
  for (const x of recent) {
    const peers = l.txs.filter((y) => y.kind === "EXPENSE" && y.categoryId === x.categoryId && y.id !== x.id && y.date > addDays(l.today, -150));
    if (peers.length < 6) continue;
    const m = median(peers.map((y) => y.amount));
    if (m > 0 && x.amount >= m * 4 && x.amount > noticeable) {
      const c = catOf(l, x.categoryId)!;
      out.push({
        id: `big-${x.id}`,
        tone: "info",
        icon: "search",
        title: s.t("ins.big.title", { amt: s.money(x.amount), note: x.note || s.cat(c) }),
        body: s.t("ins.big.body", { x: Math.round(x.amount / m), cat: s.cat(c), usual: s.money(m), date: s.day(x.date) }),
        score: 55,
        href: `/transactions?q=${encodeURIComponent(x.note)}`,
        color: c.color,
      });
    }
  }

  // 5. Repeating payments that are not marked as bills yet.
  for (const sub of subscriptionsFound(l).slice(0, 2)) {
    out.push({
      id: `sub-${sub.key}`,
      tone: "info",
      icon: "repeat",
      title: s.t("ins.sub.title", { note: sub.note, amt: s.money(sub.amount) }),
      body: s.t("ins.sub.body", { months: sub.months, year: s.money(sub.amount * 12) }),
      score: 45,
      href: "/bills",
    });
  }

  // 6. Where the month is heading.
  if (sm.expectedIncome > 0 && sm.savingsRate !== null) {
    if (sm.projected < 0) {
      out.push({
        id: "short",
        tone: "warn",
        icon: "alert",
        title: s.t("ins.short.title", { amt: s.money(-sm.projected) }),
        body: s.t("ins.short.body", { perDay: s.money(sm.burn) }),
        score: 95,
      });
    } else if (sm.savingsRate >= 0.15) {
      out.push({
        id: "saving",
        tone: "good",
        icon: "sparkles",
        title: s.t("ins.saving.title", { pct: s.pct(sm.savingsRate) }),
        body: s.t("ins.saving.body", { amt: s.money(sm.projected) }),
        score: 40,
      });
    }
  }

  // 7. Goals.
  for (const g of l.goals) {
    const e = goalEta(g, l.today);
    if (e.done) {
      out.push({ id: `goal-${g.id}`, tone: "good", icon: "trophy", title: s.t("ins.goal.done", { name: g.name }), body: s.t("ins.goal.done.body"), score: 70, href: "/goals" });
    } else if (g.deadline && !e.onTrack) {
      const need = Math.max(0, g.target - g.saved) / Math.max(1, daysBetween(l.today, g.deadline) / 30.44);
      out.push({
        id: `goal-${g.id}`,
        tone: "warn",
        icon: "target",
        title: s.t("ins.goal.behind", { name: g.name }),
        body: s.t("ins.goal.behind.body", { need: s.money(need), now: s.money(e.monthly) }),
        score: 58,
        href: "/goals",
        color: g.color,
      });
    } else if (e.eta) {
      out.push({
        id: `goal-${g.id}`,
        tone: "good",
        icon: "target",
        title: s.t("ins.goal.eta", { name: g.name, date: s.day(e.eta) }),
        body: s.t("ins.goal.eta.body", { now: s.money(e.monthly) }),
        score: 30,
        href: "/goals",
        color: g.color,
      });
    }
  }

  // 8. Small things that add up.
  const coffees = txInPeriod(l).filter((x) => x.kind === "EXPENSE" && COFFEE.test(x.note));
  if (coffees.length >= 5) {
    const total = sum(coffees.map((x) => x.amount));
    out.push({
      id: "coffee",
      tone: "info",
      icon: "coffee",
      title: s.t("ins.coffee.title", { n: coffees.length, amt: s.money(total) }),
      body: s.t("ins.coffee.body", { year: s.money((total / coffees.length) * 52) }),
      score: 35,
      href: "/transactions?q=coffee",
    });
  }

  // 9. Weekends.
  const last60 = l.txs.filter((x) => x.date > addDays(l.today, -60) && isFlexible(l, x));
  const flex60 = sum(last60.map((x) => x.amount));
  const weekend = sum(last60.filter((x) => [0, 6].includes(x.date.getUTCDay())).map((x) => x.amount));
  if (flex60 > 0 && weekend / flex60 >= 0.42) {
    out.push({
      id: "weekend",
      tone: "info",
      icon: "calendar",
      title: s.t("ins.weekend.title", { pct: s.pct(weekend / flex60) }),
      body: s.t("ins.weekend.body"),
      score: 25,
    });
  }

  // 10. Bills in the next few days.
  const soon = dueSoon(l, 3).filter((d) => d.bill.kind === "EXPENSE");
  if (soon.length) {
    out.push({
      id: "bills-soon",
      tone: "info",
      icon: "bell",
      title: s.t(soon.length === 1 ? "ins.bills.one" : "ins.bills.many", { name: soon[0].bill.name, n: soon.length, amt: s.money(sum(soon.map((d) => d.bill.amount))) }),
      body: s.t("ins.bills.body", { date: s.day(soon[0].due) }),
      score: 65,
      href: "/bills",
    });
  }

  return out.sort((a, b) => b.score - a.score);
}

function txInPeriod(l: Ledger) {
  const p = currentPeriod(l);
  return l.txs.filter((t) => inPeriod(t.date, p));
}
