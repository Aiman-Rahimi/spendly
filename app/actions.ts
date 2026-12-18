"use server";

import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getLocale, getToday, getUser, isDemo } from "@/lib/server";
import { getRates } from "@/lib/fx-server";
import { rateBetween } from "@/lib/fx";
import { CURRENCY_CODES, round } from "@/lib/money";
import { fromYmd, ymd } from "@/lib/dates";
import { ruleKeyword } from "@/lib/parse";
import { loadLedger } from "@/lib/data";
import { ask, type Answer } from "@/lib/ask";
import { makeSpeak } from "@/lib/speak";
import { createDefaultCategories, seedDemo } from "@/lib/demo";
import { limited } from "@/lib/ratelimit";
import { LOCALE_COOKIE, THEME_COOKIE, isLocale } from "@/lib/i18n";
import { shiftPeriod, periodFor } from "@/lib/dates";
import { totals } from "@/lib/finance";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function me() {
  const u = await getUser();
  if (!u) throw new Error("Not signed in");
  return u;
}

const money = z.coerce.number().finite().positive().max(1_000_000_000);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const txInput = z.object({
  kind: z.enum(["EXPENSE", "INCOME"]),
  amount: money,
  currency: z.enum(CURRENCY_CODES),
  categoryId: z.string().min(1).max(40),
  note: z.string().trim().max(120),
  date: day,
  recurring: z.boolean().optional(),
  guessCategoryId: z.string().max(40).nullish(),
});
export type TxInput = z.infer<typeof txInput>;

async function ownCategory(userId: string, id: string, kind?: "EXPENSE" | "INCOME") {
  const c = await prisma.category.findFirst({ where: { id, userId, ...(kind && { kind }) } });
  if (!c) throw new Error("Unknown category");
  return c;
}

async function learn(userId: string, note: string, categoryId: string, guess: string | null | undefined) {
  const word = ruleKeyword(note);
  if (!word || guess === categoryId) return false;
  await prisma.merchantRule.upsert({
    where: { userId_keyword: { userId, keyword: word } },
    create: { userId, keyword: word, categoryId },
    update: { categoryId, hits: { increment: 1 } },
  });
  return true;
}

function refresh() {
  revalidatePath("/", "layout");
}

export async function addTransaction(raw: TxInput): Promise<Result<{ id: string; learned: boolean }>> {
  const u = await me();
  const parsed = txInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;
  const date = fromYmd(v.date);
  const today = await getToday();
  if (date.getTime() > today.getTime() + 366 * 86_400_000) return { ok: false, error: "invalid" };
  await ownCategory(u.id, v.categoryId, v.kind);
  const fx = await getRates();
  const rate = rateBetween(v.currency, u.currency, fx.rates);
  const tx = await prisma.$transaction(async (db) => {
    let recurringId: string | null = null;
    if (v.recurring) {
      const bill = await db.recurring.create({
        data: {
          userId: u.id,
          kind: v.kind,
          name: v.note || "Monthly",
          amount: v.amount,
          currency: v.currency,
          categoryId: v.categoryId,
          dayOfMonth: date.getUTCDate(),
          startedOn: date,
          postedUntil: date,
        },
      });
      recurringId = bill.id;
    }
    return db.transaction.create({
      data: {
        userId: u.id,
        kind: v.kind,
        amount: v.amount,
        currency: v.currency,
        amountBase: round(v.amount * rate, u.currency),
        rate,
        categoryId: v.categoryId,
        note: v.note,
        date,
        recurringId,
      },
    });
  });
  const learned = await learn(u.id, v.note, v.categoryId, v.guessCategoryId);
  refresh();
  return { ok: true, id: tx.id, learned };
}

export async function updateTransaction(id: string, raw: TxInput): Promise<Result> {
  const u = await me();
  const parsed = txInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;
  const existing = await prisma.transaction.findFirst({ where: { id, userId: u.id } });
  if (!existing) return { ok: false, error: "not_found" };
  await ownCategory(u.id, v.categoryId, v.kind);
  const fx = await getRates();
  // Keep the original day's rate unless the amount or currency changed.
  const rate = existing.currency === v.currency ? Number(existing.rate) : rateBetween(v.currency, u.currency, fx.rates);
  await prisma.transaction.update({
    where: { id },
    data: {
      kind: v.kind,
      amount: v.amount,
      currency: v.currency,
      amountBase: round(v.amount * rate, u.currency),
      rate,
      categoryId: v.categoryId,
      note: v.note,
      date: fromYmd(v.date),
    },
  });
  if (existing.categoryId !== v.categoryId) await learn(u.id, v.note, v.categoryId, existing.categoryId);
  refresh();
  return { ok: true };
}

export async function deleteTransaction(id: string): Promise<Result<{ snapshot: string }>> {
  const u = await me();
  const t = await prisma.transaction.findFirst({ where: { id, userId: u.id } });
  if (!t) return { ok: false, error: "not_found" };
  await prisma.transaction.delete({ where: { id } });
  refresh();
  return { ok: true, snapshot: JSON.stringify({ ...t, date: ymd(t.date) }) };
}

export async function restoreTransaction(snapshot: string): Promise<Result> {
  const u = await me();
  const s = z
    .object({
      id: z.string().max(40),
      kind: z.enum(["EXPENSE", "INCOME"]),
      amount: z.string(),
      currency: z.enum(CURRENCY_CODES),
      amountBase: z.string(),
      rate: z.string(),
      categoryId: z.string().max(40),
      note: z.string().max(120),
      date: day,
      recurringId: z.string().nullable(),
    })
    .safeParse(JSON.parse(snapshot));
  if (!s.success) return { ok: false, error: "invalid" };
  const v = s.data;
  await ownCategory(u.id, v.categoryId);
  const bill = v.recurringId ? await prisma.recurring.findFirst({ where: { id: v.recurringId, userId: u.id } }) : null;
  await prisma.transaction.create({
    data: { ...v, userId: u.id, date: fromYmd(v.date), recurringId: bill?.id ?? null },
  });
  refresh();
  return { ok: true };
}

const importRow = z.object({
  kind: z.enum(["EXPENSE", "INCOME"]),
  amount: money,
  currency: z.enum(CURRENCY_CODES),
  categoryId: z.string().min(1).max(40),
  note: z.string().trim().max(120),
  date: day,
  key: z.string().regex(/^[a-z]{2,4}:[a-z0-9#]{1,40}$/).optional(),
});
export type ImportRowInput = z.infer<typeof importRow>;

/** Which of these import keys this user already has, so the review can untick them. */
export async function knownImportKeys(keys: string[]): Promise<string[]> {
  const u = await me();
  const list = keys.filter((k) => typeof k === "string" && k.length <= 48).slice(0, 2000);
  if (!list.length) return [];
  const rows = await prisma.transaction.findMany({ where: { userId: u.id, importKey: { in: list } }, select: { importKey: true } });
  return rows.map((r) => r.importKey!).filter(Boolean);
}

/** Saves checked rows from a receipt, pasted messages or a statement. Rows already imported are skipped. */
export async function importTransactions(raw: ImportRowInput[]): Promise<Result<{ added: number; skipped: number }>> {
  const u = await me();
  const parsed = z.array(importRow).min(1).max(1000).safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const rows = parsed.data;
  const today = await getToday();
  if (rows.some((r) => fromYmd(r.date).getTime() > today.getTime() + 366 * 86_400_000)) return { ok: false, error: "invalid" };
  // Every category must be this user's, and of the right kind.
  const ids = [...new Set(rows.map((r) => r.categoryId))];
  const own = await prisma.category.findMany({ where: { userId: u.id, id: { in: ids } }, select: { id: true, kind: true } });
  const kindOf = new Map(own.map((c) => [c.id, c.kind]));
  if (rows.some((r) => kindOf.get(r.categoryId) !== r.kind)) throw new Error("Unknown category");
  const fx = await getRates();
  const res = await prisma.transaction.createMany({
    data: rows.map((r) => {
      const rate = rateBetween(r.currency, u.currency, fx.rates);
      return {
        userId: u.id,
        kind: r.kind,
        amount: r.amount,
        currency: r.currency,
        amountBase: round(r.amount * rate, u.currency),
        rate,
        categoryId: r.categoryId,
        note: r.note,
        date: fromYmd(r.date),
        importKey: r.key ?? null,
      };
    }),
    skipDuplicates: true,
  });
  refresh();
  return { ok: true, added: res.count, skipped: rows.length - res.count };
}

export async function setBudget(categoryId: string, amount: number | null): Promise<Result> {
  const u = await me();
  await ownCategory(u.id, categoryId, "EXPENSE");
  if (amount === null || amount <= 0) {
    await prisma.budget.deleteMany({ where: { userId: u.id, categoryId } });
  } else {
    const a = money.safeParse(amount);
    if (!a.success) return { ok: false, error: "invalid" };
    await prisma.budget.upsert({
      where: { categoryId },
      create: { userId: u.id, categoryId, amount: round(a.data, u.currency) },
      update: { amount: round(a.data, u.currency) },
    });
  }
  refresh();
  return { ok: true };
}

/** Sets a budget for each everyday category: its three-month average, rounded up to a tidy number. */
export async function suggestBudgets(): Promise<Result<{ count: number }>> {
  const u = await me();
  const today = await getToday();
  const ledger = await loadLedger(u, today, await getRates());
  const cur = periodFor(today, u.monthStart);
  const sums = new Map<string, number>();
  for (let i = 1; i <= 3; i++) {
    for (const [id, v] of totals(ledger, shiftPeriod(cur, -i, u.monthStart)).byCategory) sums.set(id, (sums.get(id) ?? 0) + v / 3);
  }
  const everyday = ["food", "groceries", "transport", "shopping", "entertainment", "subscriptions", "health"];
  const step = u.currency === "JPY" || u.currency === "KRW" || u.currency === "IDR" ? 1000 : 50;
  let count = 0;
  for (const c of ledger.cats) {
    if (!c.key || !everyday.includes(c.key)) continue;
    const avg = sums.get(c.id) ?? 0;
    if (avg <= 0) continue;
    const amount = Math.ceil(avg / step) * step;
    await prisma.budget.upsert({ where: { categoryId: c.id }, create: { userId: u.id, categoryId: c.id, amount }, update: { amount } });
    count++;
  }
  refresh();
  return { ok: true, count };
}

const billInput = z.object({
  id: z.string().max(40).optional(),
  kind: z.enum(["EXPENSE", "INCOME"]),
  name: z.string().trim().min(1).max(80),
  amount: money,
  currency: z.enum(CURRENCY_CODES),
  categoryId: z.string().max(40),
  dayOfMonth: z.coerce.number().int().min(1).max(31),
});

export async function saveBill(raw: z.input<typeof billInput>): Promise<Result> {
  const u = await me();
  const p = billInput.safeParse(raw);
  if (!p.success) return { ok: false, error: "invalid" };
  const { id, ...v } = p.data;
  await ownCategory(u.id, v.categoryId, v.kind);
  if (id) {
    const n = await prisma.recurring.updateMany({ where: { id, userId: u.id }, data: v });
    if (!n.count) return { ok: false, error: "not_found" };
  } else {
    const today = await getToday();
    // Starts from today: past months are not back-filled for a bill added now.
    await prisma.recurring.create({ data: { ...v, userId: u.id, startedOn: today, postedUntil: today.getUTCDate() >= v.dayOfMonth ? today : null } });
  }
  refresh();
  return { ok: true };
}

export async function toggleBill(id: string): Promise<Result> {
  const u = await me();
  const b = await prisma.recurring.findFirst({ where: { id, userId: u.id } });
  if (!b) return { ok: false, error: "not_found" };
  const today = await getToday();
  // Resuming does not post the months it was paused for.
  await prisma.recurring.update({ where: { id }, data: { active: !b.active, ...(!b.active && { postedUntil: today }) } });
  refresh();
  return { ok: true };
}

export async function deleteBill(id: string): Promise<Result> {
  const u = await me();
  const n = await prisma.recurring.deleteMany({ where: { id, userId: u.id } });
  refresh();
  return n.count ? { ok: true } : { ok: false, error: "not_found" };
}

const goalInput = z.object({
  name: z.string().trim().min(1).max(60),
  target: money,
  deadline: day.nullish(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  icon: z.string().max(20),
});

export async function saveGoal(raw: z.input<typeof goalInput>): Promise<Result> {
  const u = await me();
  const p = goalInput.safeParse(raw);
  if (!p.success) return { ok: false, error: "invalid" };
  const v = p.data;
  await prisma.goal.create({ data: { userId: u.id, name: v.name, target: v.target, deadline: v.deadline ? fromYmd(v.deadline) : null, color: v.color, icon: v.icon } });
  refresh();
  return { ok: true };
}

export async function depositGoal(goalId: string, amount: number): Promise<Result> {
  const u = await me();
  const a = z.number().finite().refine((n) => n !== 0 && Math.abs(n) < 1e9).safeParse(amount);
  if (!a.success) return { ok: false, error: "invalid" };
  const g = await prisma.goal.findFirst({ where: { id: goalId, userId: u.id } });
  if (!g) return { ok: false, error: "not_found" };
  await prisma.goalDeposit.create({ data: { goalId, amount: round(a.data, u.currency), date: await getToday() } });
  refresh();
  return { ok: true };
}

export async function deleteGoal(id: string): Promise<Result> {
  const u = await me();
  await prisma.goal.deleteMany({ where: { id, userId: u.id } });
  refresh();
  return { ok: true };
}

export async function addCategory(raw: { name: string; kind: "EXPENSE" | "INCOME"; color: string; icon: string }): Promise<Result> {
  const u = await me();
  const p = z
    .object({ name: z.string().trim().min(1).max(40), kind: z.enum(["EXPENSE", "INCOME"]), color: z.string().regex(/^#[0-9a-f]{6}$/i), icon: z.string().max(20) })
    .safeParse(raw);
  if (!p.success) return { ok: false, error: "invalid" };
  try {
    await prisma.category.create({ data: { ...p.data, userId: u.id } });
  } catch {
    return { ok: false, error: "taken" };
  }
  refresh();
  return { ok: true };
}

export async function deleteRule(id: string): Promise<Result> {
  const u = await me();
  await prisma.merchantRule.deleteMany({ where: { id, userId: u.id } });
  refresh();
  return { ok: true };
}

export async function saveSettings(raw: { name: string; currency: string; monthStart: number }): Promise<Result> {
  const u = await me();
  const p = z
    .object({ name: z.string().trim().min(1).max(60), currency: z.enum(CURRENCY_CODES), monthStart: z.coerce.number().int().min(1).max(28) })
    .safeParse(raw);
  if (!p.success) return { ok: false, error: "invalid" };
  const v = p.data;
  await prisma.$transaction(async (db) => {
    if (v.currency !== u.currency) {
      const { rates } = await getRates();
      const factor = rateBetween(u.currency, v.currency, rates);
      // Re-express every stored base amount in the new home currency.
      await db.$executeRaw`UPDATE transactions SET amount_base = ROUND(amount_base * ${factor}, 2), rate = rate * ${factor} WHERE user_id = ${u.id}`;
      await db.$executeRaw`UPDATE budgets SET amount = ROUND(amount * ${factor}, 2) WHERE user_id = ${u.id}`;
      await db.$executeRaw`UPDATE goals SET target = ROUND(target * ${factor}, 2) WHERE user_id = ${u.id}`;
      await db.$executeRaw`UPDATE goal_deposits SET amount = ROUND(amount * ${factor}, 2) WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ${u.id})`;
    }
    await db.user.update({ where: { id: u.id }, data: v });
  });
  refresh();
  return { ok: true };
}

export async function setPrefs(p: { locale?: string; theme?: string }) {
  const jar = await cookies();
  const year = 60 * 60 * 24 * 365;
  if (p.locale && isLocale(p.locale)) jar.set(LOCALE_COOKIE, p.locale, { path: "/", maxAge: year, sameSite: "lax" });
  if (p.theme && ["light", "dark", "system"].includes(p.theme)) jar.set(THEME_COOKIE, p.theme, { path: "/", maxAge: year, sameSite: "lax" });
  refresh();
}

export async function askSpendly(question: string): Promise<Answer> {
  const u = await me();
  const q = question.slice(0, 300);
  const locale = await getLocale();
  const ledger = await loadLedger(u, await getToday(), await getRates());
  return ask(q, ledger, makeSpeak(locale, u.currency), locale);
}

const registerInput = z.object({
  name: z.string().trim().min(1, "name").max(60),
  email: z.string().trim().toLowerCase().email("email").max(200),
  password: z.string().min(8, "weak").max(200),
  currency: z.enum(CURRENCY_CODES),
});

export async function register(raw: z.input<typeof registerInput>): Promise<Result> {
  const p = registerInput.safeParse(raw);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "invalid" };
  const v = p.data;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (await limited(`register:${ip}`, 10, 60 * 60)) return { ok: false, error: "limited" };
  if (v.email.endsWith("@demo.spendly.local")) return { ok: false, error: "email" };
  const exists = await prisma.user.findUnique({ where: { email: v.email } });
  if (exists) return { ok: false, error: "taken" };
  const user = await prisma.user.create({
    data: { name: v.name, email: v.email, passwordHash: await bcrypt.hash(v.password, 10), currency: v.currency },
  });
  await createDefaultCategories(prisma, user.id);
  return { ok: true };
}

/** Makes a private sandbox account filled with sample data and returns its one-time login. */
export async function createDemo(): Promise<Result<{ email: string; password: string }>> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (await limited(`demo:${ip}`, 12, 60 * 60)) return { ok: false, error: "limited" };
  // Sandboxes last a day.
  await prisma.user.deleteMany({ where: { email: { endsWith: "@demo.spendly.local" }, createdAt: { lt: new Date(Date.now() - 86_400_000) } } });
  const email = `demo-${randomBytes(6).toString("hex")}@demo.spendly.local`;
  const password = randomBytes(18).toString("base64url");
  const user = await prisma.user.create({
    data: { name: "Nadia", email, passwordHash: await bcrypt.hash(password, 8), currency: "MYR" },
  });
  const { rates } = await getRates();
  await seedDemo(prisma, user.id, await getToday(), rates, Number.parseInt(randomBytes(2).toString("hex"), 16));
  return { ok: true, email, password };
}

export async function resetDemo(): Promise<Result> {
  const u = await me();
  if (!isDemo(u.email)) return { ok: false, error: "not_demo" };
  await prisma.$transaction([
    prisma.transaction.deleteMany({ where: { userId: u.id } }),
    prisma.recurring.deleteMany({ where: { userId: u.id } }),
    prisma.budget.deleteMany({ where: { userId: u.id } }),
    prisma.goal.deleteMany({ where: { userId: u.id } }),
    prisma.merchantRule.deleteMany({ where: { userId: u.id } }),
    prisma.category.deleteMany({ where: { userId: u.id } }),
    prisma.user.update({ where: { id: u.id }, data: { currency: "MYR", monthStart: 1 } }),
  ]);
  const { rates } = await getRates();
  await seedDemo(prisma, u.id, await getToday(), rates);
  refresh();
  return { ok: true };
}

export async function deleteAccount(confirm: string): Promise<Result> {
  const u = await me();
  if (confirm !== "DELETE") return { ok: false, error: "confirm" };
  await prisma.user.delete({ where: { id: u.id } });
  return { ok: true };
}

