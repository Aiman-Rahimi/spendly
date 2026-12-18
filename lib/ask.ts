/**
 * "Ask Spendly": answers questions about the user's own money in English or Malay.
 * It matches the question to one of a set of known intents and computes the answer from
 * the ledger. It never guesses: an unknown question gets a list of what it can answer.
 */
import { addDays, formatMonth, inPeriod, periodFor, shiftPeriod, type Period } from "./dates";
import { budgetStatus, catOf, currentPeriod, goalEta, isFlexible, summary, totals, upcoming, type Cat, type Ledger } from "./finance";
import { subscriptionsFound, type Speak } from "./insights";
import { sum } from "./money";
import { findCategory, parseQuickAdd } from "./parse";
import type { Key } from "./i18n";

export type Answer = {
  intent: string;
  text: string;
  bars?: { label: string; value: number; color: string; display: string }[];
  stat?: { label: string; value: string; tone?: "good" | "warn" };
  suggestions: Key[];
};

export const STARTERS: Key[] = ["ask.q.month", "ask.q.food", "ask.q.afford", "ask.q.save", "ask.q.daily", "ask.q.subs"];

const has = (q: string, words: string[]) => words.some((w) => new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, "iu").test(q));

const MONTHS_EN = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTHS_MS = ["januari", "februari", "mac", "april", "mei", "jun", "julai", "ogos", "september", "oktober", "november", "disember"];

/** Which stretch of time the question is about. */
function periodOf(q: string, l: Ledger): { p: Period; key: Key; vars?: Record<string, string> } {
  const cur = currentPeriod(l);
  if (has(q, ["last month", "bulan lepas", "bulan lalu", "previous month"])) return { p: shiftPeriod(cur, -1, l.monthStart), key: "ask.when.lastMonth" };
  if (has(q, ["today", "hari ni", "hari ini", "harini"])) return { p: { start: l.today, end: l.today, days: 1, label: l.today }, key: "ask.when.today" };
  if (has(q, ["this week", "minggu ni", "minggu ini"])) {
    const start = addDays(l.today, -((l.today.getUTCDay() + 6) % 7));
    return { p: { start, end: l.today, days: 7, label: start }, key: "ask.when.thisWeek" };
  }
  if (has(q, ["last week", "minggu lepas", "minggu lalu"])) {
    const start = addDays(l.today, -((l.today.getUTCDay() + 6) % 7) - 7);
    return { p: { start, end: addDays(start, 6), days: 7, label: start }, key: "ask.when.lastWeek" };
  }
  if (has(q, ["this year", "tahun ni", "tahun ini", "year to date", "ytd"])) {
    const start = new Date(Date.UTC(l.today.getUTCFullYear(), 0, 1));
    return { p: { start, end: l.today, days: 365, label: start }, key: "ask.when.thisYear" };
  }
  for (let m = 0; m < 12; m++) {
    if (has(q, [MONTHS_EN[m], MONTHS_MS[m], MONTHS_EN[m].slice(0, 3)])) {
      const y = m > l.today.getUTCMonth() ? l.today.getUTCFullYear() - 1 : l.today.getUTCFullYear();
      const p = periodFor(new Date(Date.UTC(y, m, 15)), l.monthStart);
      return { p, key: "ask.when.month", vars: { month: "" } };
    }
  }
  return { p: cur, key: "ask.when.thisMonth" };
}

function categoryIn(q: string, l: Ledger, s: Speak, kind: "EXPENSE" | "INCOME" = "EXPENSE"): Cat | null {
  const cats = l.cats.filter((c) => c.kind === kind);
  for (const c of cats) {
    const names = [s.cat(c), c.name, c.key ?? ""].filter((n) => n.length > 2).map((n) => n.toLowerCase().replace(/[^\p{L} ]/gu, ""));
    if (names.some((n) => has(q, [n]))) return c;
  }
  const id = findCategory(q, kind, l.cats.map((c) => ({ id: c.id, key: c.key, name: c.name, kind: c.kind })));
  return id ? catOf(l, id) ?? null : null;
}

export function ask(question: string, l: Ledger, s: Speak, locale = "en"): Answer {
  const q = question.toLowerCase().trim();
  const sm = summary(l);
  const when = periodOf(q, l);
  const whenText = when.key === "ask.when.month" ? formatMonth(when.p.label, locale, false) : s.t(when.key);

  // Afford: "can I afford RM800", "mampu ke beli phone 2500"
  if (has(q, ["afford", "mampu", "boleh beli", "can i buy", "should i buy", "patut beli", "cukup ke", "enough"])) {
    const amt = parseQuickAdd(question, { today: l.today, currency: l.currency }).amount;
    if (!amt) return { intent: "afford", text: s.t("ask.afford.noAmount"), suggestions: ["ask.q.afford", "ask.q.daily"] };
    const after = sm.safe - amt;
    const ok = after >= 0;
    const tight = ok && after < sm.burn * Math.max(1, sm.daysLeft - 1);
    return {
      intent: "afford",
      text: s.t(!ok ? "ask.afford.no" : tight ? "ask.afford.tight" : "ask.afford.yes", {
        amt: s.money(amt),
        safe: s.money(sm.safe),
        after: s.money(Math.abs(after)),
        perDay: s.money(Math.max(0, after) / sm.daysLeft),
        days: sm.daysLeft,
        saving: s.money(sm.savingsPlan),
      }),
      stat: { label: s.t("ask.afford.stat"), value: s.money(sm.safe), tone: ok ? "good" : "warn" },
      suggestions: ["ask.q.save", "ask.q.daily"],
    };
  }

  // Daily allowance
  if (has(q, ["per day", "a day", "sehari", "daily", "safe to spend", "boleh belanja", "left to spend", "baki", "tinggal berapa", "how much left", "remaining"])) {
    return {
      intent: "daily",
      text: s.t("ask.daily", { perDay: s.money(sm.safePerDay), safe: s.money(sm.safe), days: sm.daysLeft, bills: s.money(sm.billsLeft) }),
      stat: { label: s.t("ask.daily.stat"), value: s.money(sm.safePerDay), tone: sm.safePerDay > 0 ? "good" : "warn" },
      suggestions: ["ask.q.afford", "ask.q.forecast"],
    };
  }

  // Forecast
  if (has(q, ["end of month", "month end", "end the month", "month will end", "will this month", "how will", "hujung bulan", "akhir bulan", "forecast", "projected", "ramalan", "will i", "adakah saya"])) {
    return {
      intent: "forecast",
      text: s.t(sm.projected >= 0 ? "ask.forecast.plus" : "ask.forecast.minus", {
        amt: s.money(Math.abs(sm.projected)),
        spend: s.money(sm.projectedSpend),
        income: s.money(sm.expectedIncome),
        burn: s.money(sm.burn),
      }),
      stat: { label: s.t("ask.forecast.stat"), value: s.money(sm.projected, { sign: true }), tone: sm.projected >= 0 ? "good" : "warn" },
      suggestions: ["ask.q.save", "ask.q.daily"],
    };
  }

  // Saving tips
  if (has(q, ["save", "saving tips", "jimat", "cut", "kurangkan", "reduce", "tips", "berjimat", "where can i"])) {
    const p = currentPeriod(l);
    const prev = [1, 2, 3].map((i) => shiftPeriod(p, -i, l.monthStart));
    const flex = new Map<string, number>();
    // Everyday categories only: a one-off trip or a clinic visit is not a habit to trim.
    const everyday = (id: string) => {
      const key = catOf(l, id)?.key;
      return !key || ["food", "groceries", "transport", "shopping", "entertainment", "subscriptions"].includes(key);
    };
    for (const t of l.txs) if (prev.some((pp) => inPeriod(t.date, pp)) && isFlexible(l, t) && everyday(t.categoryId)) flex.set(t.categoryId, (flex.get(t.categoryId) ?? 0) + t.amount / 3);
    const top = [...flex.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (!top.length) return { intent: "save", text: s.t("ask.empty"), suggestions: STARTERS.slice(0, 3) };
    const subs = subscriptionsFound(l);
    const subsMonthly = sum(l.bills.filter((b) => b.active && catOf(l, b.categoryId)?.key === "subscriptions").map((b) => b.amount)) + sum(subs.map((x) => x.amount));
    const lines = top.map(([id, v]) => s.t("ask.save.line", { cat: s.cat(catOf(l, id)!), avg: s.money(v), cut: s.money(v * 0.15), year: s.money(v * 0.15 * 12) }));
    return {
      intent: "save",
      text: [s.t("ask.save.intro"), ...lines, subsMonthly > 0 ? s.t("ask.save.subs", { amt: s.money(subsMonthly) }) : ""].filter(Boolean).join("\n"),
      bars: top.map(([id, v]) => {
        const c = catOf(l, id)!;
        return { label: s.cat(c), value: v, color: c.color, display: s.money(v) };
      }),
      suggestions: ["ask.q.subs", "ask.q.budget"],
    };
  }

  // Subscriptions and bills
  if (has(q, ["subscription", "subscriptions", "langganan", "bills", "bil", "recurring", "netflix", "spotify", "due", "tertunggak"])) {
    const bills = l.bills.filter((b) => b.active && b.kind === "EXPENSE");
    const found = subscriptionsFound(l);
    const total = sum(bills.map((b) => b.amount));
    const next = upcoming(l).filter((u) => u.bill.kind === "EXPENSE")[0];
    return {
      intent: "bills",
      text: [
        s.t("ask.bills", { n: bills.length, amt: s.money(total), year: s.money(total * 12) }),
        next ? s.t("ask.bills.next", { name: next.bill.name, amt: s.money(next.bill.amount), date: s.day(next.due) }) : "",
        found.length ? s.t("ask.bills.found", { list: found.map((f) => f.note).slice(0, 3).join(", ") }) : "",
      ]
        .filter(Boolean)
        .join("\n"),
      bars: bills
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 6)
        .map((b) => ({ label: b.name, value: b.amount, color: catOf(l, b.categoryId)?.color ?? "#2563eb", display: s.money(b.amount) })),
      suggestions: ["ask.q.save", "ask.q.forecast"],
    };
  }

  // Budgets
  if (has(q, ["budget", "budgets", "bajet", "limit", "had"])) {
    const bs = budgetStatus(l);
    if (!bs.length) return { intent: "budget", text: s.t("ask.budget.none"), suggestions: ["ask.q.month"] };
    const risky = bs.filter((b) => b.state === "over" || b.state === "risk");
    return {
      intent: "budget",
      text: risky.length
        ? s.t("ask.budget.risk", { list: risky.map((b) => s.cat(b.category)).join(", "), n: bs.length - risky.length })
        : s.t("ask.budget.ok", { n: bs.length }),
      bars: bs.map((b) => ({ label: s.cat(b.category), value: Math.min(1.5, b.pct), color: b.state === "over" ? "#e03131" : b.state === "risk" ? "#f08c00" : b.category.color, display: s.pct(b.pct) })),
      suggestions: ["ask.q.save", "ask.q.daily"],
    };
  }

  // Goals
  if (has(q, ["goal", "goals", "matlamat", "simpanan", "saving for", "tabung", "target"])) {
    if (!l.goals.length) return { intent: "goal", text: s.t("ask.goal.none"), suggestions: ["ask.q.month"] };
    const lines = l.goals.map((g) => {
      const e = goalEta(g, l.today);
      if (e.done) return s.t("ask.goal.done", { name: g.name });
      return s.t(e.eta ? "ask.goal.line" : "ask.goal.line.noEta", { name: g.name, pct: s.pct(g.saved / g.target), left: s.money(g.target - g.saved), date: e.eta ? s.day(e.eta) : "" });
    });
    return {
      intent: "goal",
      text: lines.join("\n"),
      bars: l.goals.map((g) => ({ label: g.name, value: g.saved / g.target, color: g.color, display: s.pct(g.saved / g.target) })),
      suggestions: ["ask.q.afford", "ask.q.forecast"],
    };
  }

  // Biggest payments
  if (has(q, ["biggest", "largest", "most expensive", "paling besar", "paling mahal", "top", "terbesar", "termahal"])) {
    const list = l.txs.filter((t) => t.kind === "EXPENSE" && inPeriod(t.date, when.p)).sort((a, b) => b.amount - a.amount).slice(0, 5);
    if (!list.length) return { intent: "biggest", text: s.t("ask.none", { when: whenText }), suggestions: STARTERS.slice(0, 3) };
    return {
      intent: "biggest",
      text: s.t("ask.biggest", { when: whenText, note: list[0].note, amt: s.money(list[0].amount) }),
      bars: list.map((t) => ({ label: t.note || s.cat(catOf(l, t.categoryId)!), value: t.amount, color: catOf(l, t.categoryId)?.color ?? "#2563eb", display: s.money(t.amount) })),
      suggestions: ["ask.q.save", "ask.q.compare"],
    };
  }

  // Compare
  if (has(q, ["compare", "banding", "bandingkan", "vs", "versus", "than last month", "berbanding", "naik", "turun", "more or less"])) {
    const diff = sm.lastSameDay > 0 ? (sm.expense - sm.lastSameDay) / sm.lastSameDay : 0;
    const cur = totals(l, currentPeriod(l));
    const prevP = shiftPeriod(currentPeriod(l), -1, l.monthStart);
    const prev = totals(l, prevP);
    const moves = [...new Set([...cur.byCategory.keys(), ...prev.byCategory.keys()])]
      .map((id) => ({ id, d: (cur.byCategory.get(id) ?? 0) - (prev.byCategory.get(id) ?? 0) * (sm.elapsed / prevP.days) }))
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
      .slice(0, 4);
    return {
      intent: "compare",
      text: s.t(diff <= 0 ? "ask.compare.less" : "ask.compare.more", { pct: s.pct(Math.abs(diff)), now: s.money(sm.expense), then: s.money(sm.lastSameDay), day: sm.elapsed }),
      bars: moves.map((m) => {
        const c = catOf(l, m.id)!;
        return { label: s.cat(c), value: m.d, color: m.d > 0 ? "#e03131" : "#2f9e44", display: s.money(m.d, { sign: true }) };
      }),
      suggestions: ["ask.q.save", "ask.q.food"],
    };
  }

  // Income
  if (has(q, ["income", "earn", "earned", "pendapatan", "gaji", "salary", "dapat berapa", "masuk berapa"])) {
    const list = l.txs.filter((t) => t.kind === "INCOME" && inPeriod(t.date, when.p));
    const total = sum(list.map((t) => t.amount));
    const by = new Map<string, number>();
    for (const t of list) by.set(t.categoryId, (by.get(t.categoryId) ?? 0) + t.amount);
    return {
      intent: "income",
      text: s.t("ask.income", { when: whenText, amt: s.money(total) }),
      bars: [...by.entries()].map(([id, v]) => {
        const c = catOf(l, id)!;
        return { label: s.cat(c), value: v, color: c.color, display: s.money(v) };
      }),
      suggestions: ["ask.q.month", "ask.q.forecast"],
    };
  }

  // Spending, optionally in one category
  const cat = categoryIn(q, l, s);
  const asksSpend = has(q, ["spend", "spent", "spending", "belanja", "berbelanja", "habis", "guna", "cost", "kos", "how much", "berapa", "total", "jumlah"]);
  if (cat || asksSpend) {
    const list = l.txs.filter((t) => t.kind === "EXPENSE" && inPeriod(t.date, when.p) && (!cat || t.categoryId === cat.id));
    const total = sum(list.map((t) => t.amount));
    if (cat) {
      const prev = shiftPeriod(when.p.days >= 28 ? when.p : currentPeriod(l), -1, l.monthStart);
      const prevTotal = sum(l.txs.filter((t) => t.kind === "EXPENSE" && t.categoryId === cat.id && inPeriod(t.date, prev)).map((t) => t.amount));
      const top = [...list].sort((a, b) => b.amount - a.amount).slice(0, 4);
      return {
        intent: "category",
        text: [
          s.t("ask.cat", { cat: s.cat(cat), when: whenText, amt: s.money(total), n: list.length }),
          when.p.days >= 28 && prevTotal > 0 ? s.t("ask.cat.prev", { amt: s.money(prevTotal) }) : "",
        ]
          .filter(Boolean)
          .join(" "),
        bars: top.map((t) => ({ label: t.note || s.cat(cat), value: t.amount, color: cat.color, display: s.money(t.amount) })),
        suggestions: ["ask.q.compare", "ask.q.save"],
      };
    }
    const by = new Map<string, number>();
    for (const t of list) by.set(t.categoryId, (by.get(t.categoryId) ?? 0) + t.amount);
    const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return {
      intent: "total",
      text: list.length
        ? s.t("ask.total", { when: whenText, amt: s.money(total), n: list.length, top: top[0] ? s.cat(catOf(l, top[0][0])!) : "" })
        : s.t("ask.none", { when: whenText }),
      bars: top.map(([id, v]) => {
        const c = catOf(l, id)!;
        return { label: s.cat(c), value: v, color: c.color, display: s.money(v) };
      }),
      suggestions: ["ask.q.compare", "ask.q.biggest"],
    };
  }

  if (has(q, ["hi", "hello", "hai", "helo", "assalamualaikum", "hey", "help", "tolong", "what can you do", "apa boleh"])) {
    return { intent: "hello", text: s.t("ask.hello"), suggestions: STARTERS };
  }

  return { intent: "unknown", text: s.t("ask.unknown"), suggestions: STARTERS };
}
