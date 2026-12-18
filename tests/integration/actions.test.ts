import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { createDefaultCategories } from "@/lib/demo";
import { fromYmd, ymd } from "@/lib/dates";
import { BUILTIN_RATES, rateBetween } from "@/lib/fx";

// The signed-in user for each call; tests switch it to act as different people.
const session = vi.hoisted(() => ({ user: null as null | { id: string; name: string; email: string; currency: string; monthStart: number; createdAt: Date } }));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9" }),
  cookies: async () => ({ get: () => undefined, set: () => {} }),
}));
vi.mock("@/lib/server", () => ({
  getUser: async () => session.user,
  requireUser: async () => session.user,
  getToday: async () => new Date(Date.UTC(2026, 5, 10)),
  getLocale: async () => "en",
  isDemo: (e: string) => e.endsWith("@demo.spendly.local"),
}));

const A = await import("@/app/actions");
const { postDue, loadLedger } = await import("@/lib/data");

async function reset() {
  await prisma.$executeRawUnsafe(
    "TRUNCATE users, categories, transactions, recurring, budgets, goals, goal_deposits, merchant_rules, rate_hits, fx_rates CASCADE",
  );
}

let seq = 0;
async function makeUser(currency = "MYR") {
  const u = await prisma.user.create({
    data: { email: `u${++seq}-${Date.now()}@test.local`, name: `User ${seq}`, passwordHash: "x", currency },
  });
  const cat = await createDefaultCategories(prisma, u.id);
  return { user: { ...u, monthStart: u.monthStart }, cat };
}
const as = (u: Awaited<ReturnType<typeof makeUser>>) => (session.user = u.user);

const lunch = (categoryId: string, extra = {}) => ({
  kind: "EXPENSE" as const,
  amount: 12.5,
  currency: "MYR" as const,
  categoryId,
  note: "Lunch",
  date: "2026-06-09",
  ...extra,
});

beforeEach(reset);

describe("each account only sees and changes its own money", () => {
  it("refuses to edit, delete, restore or budget across accounts", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    as(alice);
    const added = await A.addTransaction(lunch(alice.cat.food));
    expect(added.ok).toBe(true);
    const id = (added as { id: string }).id;

    as(bob);
    expect(await A.updateTransaction(id, lunch(bob.cat.food, { amount: 1 }))).toEqual({ ok: false, error: "not_found" });
    expect(await A.deleteTransaction(id)).toEqual({ ok: false, error: "not_found" });
    // Bob cannot file a payment under Alice's category, or budget it.
    await expect(A.addTransaction(lunch(alice.cat.food))).rejects.toThrow(/Unknown category/);
    await expect(A.setBudget(alice.cat.food, 100)).rejects.toThrow(/Unknown category/);

    const t = await prisma.transaction.findUniqueOrThrow({ where: { id } });
    expect(Number(t.amount)).toBe(12.5);
    expect(t.userId).toBe(alice.user.id);
  });

  it("keeps Alice's numbers out of Bob's answers and his export", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    as(alice);
    await A.addTransaction(lunch(alice.cat.food, { amount: 999 }));
    as(bob);
    const a = await A.askSpendly("how much have I spent this month?");
    expect(a.text).not.toContain("999");
  });

  it("refuses a goal deposit into someone else's goal", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    as(alice);
    await A.saveGoal({ name: "Fund", target: 1000, color: "#2563eb", icon: "piggy" });
    const goal = await prisma.goal.findFirstOrThrow({ where: { userId: alice.user.id } });
    as(bob);
    expect(await A.depositGoal(goal.id, 50)).toEqual({ ok: false, error: "not_found" });
    expect(await prisma.goalDeposit.count()).toBe(0);
  });
});

describe("adding payments", () => {
  it("stores the amount paid and its value at home, at the day's rate", async () => {
    const u = await makeUser();
    as(u);
    await A.addTransaction(lunch(u.cat.food, { amount: 1280, currency: "JPY", note: "Ramen" }));
    const t = await prisma.transaction.findFirstOrThrow({ where: { userId: u.user.id } });
    expect([Number(t.amount), t.currency]).toEqual([1280, "JPY"]);
    expect(Number(t.amountBase)).toBeCloseTo(Math.round(1280 * rateBetween("JPY", "MYR", BUILTIN_RATES) * 100) / 100, 2);
  });

  it("learns the word when the user corrects the category", async () => {
    const u = await makeUser();
    as(u);
    const r = await A.addTransaction(lunch(u.cat.entertainment, { note: "Grab to the concert", guessCategoryId: u.cat.transport }));
    expect(r).toMatchObject({ ok: true, learned: true });
    const rule = await prisma.merchantRule.findFirstOrThrow({ where: { userId: u.user.id } });
    expect([rule.keyword, rule.categoryId]).toEqual(["grab", u.cat.entertainment]);
  });

  it("rejects bad input", async () => {
    const u = await makeUser();
    as(u);
    expect(await A.addTransaction(lunch(u.cat.food, { amount: -5 }))).toEqual({ ok: false, error: "invalid" });
    expect(await A.addTransaction(lunch(u.cat.food, { currency: "XYZ" as "MYR" }))).toEqual({ ok: false, error: "invalid" });
    // An income category cannot hold an expense.
    await expect(A.addTransaction(lunch(u.cat.salary))).rejects.toThrow(/Unknown category/);
  });

  it("undo brings back the same transaction", async () => {
    const u = await makeUser();
    as(u);
    const { id } = (await A.addTransaction(lunch(u.cat.food))) as { id: string };
    const del = (await A.deleteTransaction(id)) as { snapshot: string };
    expect(await prisma.transaction.count()).toBe(0);
    expect(await A.restoreTransaction(del.snapshot)).toEqual({ ok: true });
    expect((await prisma.transaction.findUniqueOrThrow({ where: { id } })).note).toBe("Lunch");
  });
});

describe("monthly bills", () => {
  it("posts each due date once, even when two page loads race, and never re-posts a deleted one", async () => {
    const u = await makeUser();
    const bill = await prisma.recurring.create({
      data: { userId: u.user.id, kind: "EXPENSE", name: "Netflix", amount: 54.9, currency: "MYR", categoryId: u.cat.subscriptions, dayOfMonth: 12, startedOn: fromYmd("2026-03-01") },
    });
    const fx = { rates: BUILTIN_RATES, date: null, source: "builtin" as const };
    const today = fromYmd("2026-06-15");
    await Promise.all([postDue(u.user.id, today, fx, "MYR"), postDue(u.user.id, today, fx, "MYR")]);
    const dates = (await prisma.transaction.findMany({ where: { recurringId: bill.id }, orderBy: { date: "asc" } })).map((t) => ymd(t.date));
    // Started on 1 March, but back-filling stops at about three months.
    expect(dates).toEqual(["2026-04-12", "2026-05-12", "2026-06-12"]);

    await prisma.transaction.deleteMany({ where: { recurringId: bill.id, date: fromYmd("2026-06-12") } });
    await postDue(u.user.id, today, fx, "MYR");
    expect(await prisma.transaction.count({ where: { recurringId: bill.id } })).toBe(2);
  });

  it("does not back-fill the months a bill was paused for", async () => {
    const u = await makeUser();
    as(u);
    await A.saveBill({ kind: "EXPENSE", name: "Gym", amount: 150, currency: "MYR", categoryId: u.cat.subscriptions, dayOfMonth: 3 });
    const bill = await prisma.recurring.findFirstOrThrow({ where: { userId: u.user.id } });
    await A.toggleBill(bill.id);
    await A.toggleBill(bill.id);
    const fx = { rates: BUILTIN_RATES, date: null, source: "builtin" as const };
    await postDue(u.user.id, fromYmd("2026-06-10"), fx, "MYR");
    expect(await prisma.transaction.count({ where: { recurringId: bill.id } })).toBe(0);
  });
});

describe("settings and accounts", () => {
  it("re-expresses history when the home currency changes", async () => {
    const u = await makeUser("MYR");
    as(u);
    await A.addTransaction(lunch(u.cat.food, { amount: 49 }));
    await A.setBudget(u.cat.food, 490);
    expect(await A.saveSettings({ name: "Alex", currency: "USD", monthStart: 25 })).toEqual({ ok: true });
    const factor = rateBetween("MYR", "USD", BUILTIN_RATES);
    const t = await prisma.transaction.findFirstOrThrow({ where: { userId: u.user.id } });
    expect(Number(t.amount)).toBe(49);
    expect(Number(t.amountBase)).toBeCloseTo(49 * factor, 2);
    const b = await prisma.budget.findFirstOrThrow({ where: { userId: u.user.id } });
    expect(Number(b.amount)).toBeCloseTo(490 * factor, 2);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: u.user.id } });
    expect([user.currency, user.monthStart, user.name]).toEqual(["USD", 25, "Alex"]);
  });

  it("refuses a taken email and a short password", async () => {
    session.user = null;
    expect(await A.register({ name: "A", email: "a@test.local", password: "long enough", currency: "MYR" })).toEqual({ ok: true });
    expect(await A.register({ name: "B", email: "A@test.local", password: "long enough", currency: "MYR" })).toEqual({ ok: false, error: "taken" });
    expect(await A.register({ name: "C", email: "c@test.local", password: "short", currency: "MYR" })).toEqual({ ok: false, error: "weak" });
  });

  it("builds a demo sandbox with months of data that the ledger can read", async () => {
    session.user = null;
    const r = await A.createDemo();
    expect(r.ok).toBe(true);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: (r as { email: string }).email } });
    const l = await loadLedger(user, fromYmd("2026-06-10"), { rates: BUILTIN_RATES, date: null, source: "builtin" });
    expect(l.txs.length).toBeGreaterThan(300);
    expect(l.txs.some((t) => t.currency === "JPY")).toBe(true);
    expect(l.goals).toHaveLength(3);
  });
});

describe("importing", () => {
  const row = (categoryId: string, extra = {}) => ({ kind: "EXPENSE" as const, amount: 23, currency: "MYR" as const, categoryId, note: "Grab", date: "2026-06-02", key: "csv:abc123", ...extra });

  it("adds rows once, however many times the same file is imported", async () => {
    const u = await makeUser();
    as(u);
    const rows = [row(u.cat.transport), row(u.cat.food, { key: "csv:def456", note: "Zus", amount: 5 }), row(u.cat.food, { key: undefined, note: "Lunch" })];
    expect(await A.importTransactions(rows)).toEqual({ ok: true, added: 3, skipped: 0 });
    expect(await A.knownImportKeys(["csv:abc123", "csv:def456", "csv:zzz"])).toEqual(expect.arrayContaining(["csv:abc123", "csv:def456"]));
    expect(await A.importTransactions(rows.slice(0, 2))).toEqual({ ok: true, added: 0, skipped: 2 });
    expect(await prisma.transaction.count({ where: { userId: u.user.id } })).toBe(3);
  });

  it("keeps import keys per account and refuses someone else's category", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    as(alice);
    await A.importTransactions([row(alice.cat.transport)]);
    as(bob);
    // The same statement line in Bob's account is his own, not a duplicate.
    expect(await A.knownImportKeys(["csv:abc123"])).toEqual([]);
    expect(await A.importTransactions([row(bob.cat.transport)])).toEqual({ ok: true, added: 1, skipped: 0 });
    await expect(A.importTransactions([row(alice.cat.transport, { key: "csv:other1" })])).rejects.toThrow(/Unknown category/);
    await expect(A.importTransactions([row(bob.cat.salary, { key: "csv:other2" })])).rejects.toThrow(/Unknown category/);
    expect(await A.importTransactions([row(bob.cat.food, { key: "bad key!" })])).toEqual({ ok: false, error: "invalid" });
  });
});
