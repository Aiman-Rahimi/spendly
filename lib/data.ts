import "server-only";
import { prisma } from "./prisma";
import { addDays, nextDue, ymd } from "./dates";
import { convert, rateBetween, type RateTable } from "./fx";
import { round } from "./money";
import type { Ledger } from "./finance";

/**
 * Turns monthly bills and income into transactions on the days they fell due.
 * `postedUntil` moves forward as it goes, so a deleted transaction is not posted again,
 * and the unique (recurring, date) index stops two page loads posting the same day twice.
 */
export async function postDue(userId: string, today: Date, fx: RateTable, base: string) {
  const bills = await prisma.recurring.findMany({ where: { userId, active: true } });
  for (const b of bills) {
    let from = b.postedUntil ? addDays(b.postedUntil, 1) : b.startedOn;
    // Never back-fill more than three months for an old, forgotten bill.
    const floor = addDays(today, -92);
    if (from < floor) from = floor;
    const rows = [];
    let due = nextDue(b.dayOfMonth, from);
    while (due <= today) {
      const rate = rateBetween(b.currency, base, fx.rates);
      rows.push({
        userId,
        kind: b.kind,
        amount: b.amount,
        currency: b.currency,
        amountBase: round(Number(b.amount) * rate, base),
        rate,
        categoryId: b.categoryId,
        note: b.name,
        date: due,
        recurringId: b.id,
      });
      due = nextDue(b.dayOfMonth, addDays(due, 1));
    }
    if (!rows.length) continue;
    await prisma.$transaction([
      prisma.transaction.createMany({ data: rows, skipDuplicates: true }),
      prisma.recurring.update({ where: { id: b.id }, data: { postedUntil: rows[rows.length - 1].date } }),
    ]);
  }
}

export async function loadLedger(user: { id: string; currency: string; monthStart: number }, today: Date, fx: RateTable): Promise<Ledger> {
  await postDue(user.id, today, fx, user.currency);
  const since = new Date(Date.UTC(today.getUTCFullYear() - 1, today.getUTCMonth(), 1));
  const [txs, cats, bills, budgets, goals] = await Promise.all([
    prisma.transaction.findMany({ where: { userId: user.id, date: { gte: since } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    prisma.category.findMany({ where: { userId: user.id }, orderBy: { name: "asc" } }),
    prisma.recurring.findMany({ where: { userId: user.id }, orderBy: { dayOfMonth: "asc" } }),
    prisma.budget.findMany({ where: { userId: user.id } }),
    prisma.goal.findMany({ where: { userId: user.id }, include: { deposits: true }, orderBy: { createdAt: "asc" } }),
  ]);
  return {
    currency: user.currency,
    monthStart: user.monthStart,
    today,
    txs: txs.map((t) => ({
      id: t.id,
      kind: t.kind,
      amount: Number(t.amountBase),
      original: Number(t.amount),
      currency: t.currency,
      categoryId: t.categoryId,
      note: t.note,
      date: t.date,
      recurringId: t.recurringId,
    })),
    cats: cats.map((c) => ({ id: c.id, key: c.key, name: c.name, kind: c.kind, icon: c.icon, color: c.color })),
    bills: bills.map((b) => ({
      id: b.id,
      kind: b.kind,
      name: b.name,
      amount: round(convert(Number(b.amount), b.currency, user.currency, fx.rates), user.currency),
      original: Number(b.amount),
      currency: b.currency,
      categoryId: b.categoryId,
      dayOfMonth: b.dayOfMonth,
      active: b.active,
    })),
    budgets: budgets.map((b) => ({ categoryId: b.categoryId, amount: Number(b.amount) })),
    goals: goals.map((g) => ({
      id: g.id,
      name: g.name,
      target: Number(g.target),
      saved: g.deposits.reduce((a, d) => a + Number(d.amount), 0),
      deadline: g.deadline,
      color: g.color,
      icon: g.icon,
      deposits: g.deposits.map((d) => ({ amount: Number(d.amount), date: d.date })),
    })),
  };
}

/** Dates are sent to client components as strings. */
export function serialTx(t: Ledger["txs"][number]) {
  return { ...t, date: ymd(t.date) };
}
export type SerialTx = ReturnType<typeof serialTx>;

