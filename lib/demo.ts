/**
 * Sample data for the demo sandbox: about six months of a Kuala Lumpur professional's money,
 * including a trip to Japan paid in yen and a few US-dollar subscriptions.
 */
import type { PrismaClient, Kind } from "@prisma/client";
import { DEFAULT_CATEGORIES } from "./categories";
import { addDays, daysInMonth, nextDue } from "./dates";
import { rateBetween } from "./fx";
import { round } from "./money";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CATEGORY_NAMES: Record<string, string> = {
  food: "Food & drink", groceries: "Groceries", transport: "Transport", housing: "Housing", bills: "Utilities",
  subscriptions: "Subscriptions", shopping: "Shopping", entertainment: "Entertainment", health: "Health", education: "Education",
  travel: "Travel", family: "Family", giving: "Giving", other: "Other", salary: "Salary", freelance: "Freelance",
  gifts: "Gifts received", refunds: "Refunds", investments: "Investments", other_income: "Other income",
};

export async function createDefaultCategories(db: PrismaClient, userId: string) {
  await db.category.createMany({
    data: DEFAULT_CATEGORIES.map((c) => ({ userId, key: c.key, name: CATEGORY_NAMES[c.key], kind: c.kind as Kind, icon: c.icon, color: c.color })),
    skipDuplicates: true,
  });
  const cats = await db.category.findMany({ where: { userId } });
  return Object.fromEntries(cats.filter((c) => c.key).map((c) => [c.key!, c.id])) as Record<string, string>;
}

type Row = { kind: Kind; amount: number; currency: string; cat: string; note: string; date: Date; recurringId?: string };

export async function seedDemo(db: PrismaClient, userId: string, today: Date, rates: Record<string, number>, seed = 7) {
  const r = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const between = (a: number, b: number, step = 0.1) => Math.round((a + r() * (b - a)) / step) * step;
  const chance = (p: number) => r() < p;

  const cat = await createDefaultCategories(db, userId);
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 6, 1));
  const rows: Row[] = [];
  const add = (date: Date, cat: string, note: string, amount: number, currency = "MYR", kind: Kind = "EXPENSE") =>
    rows.push({ kind, amount: round(amount, currency), currency, cat, note, date });

  // Monthly bills and income, posted by the same rule the app uses.
  const billDefs = [
    { name: "Rent · Mont Kiara condo", amount: 1350, day: 1, cat: "housing", kind: "EXPENSE" },
    { name: "Gym membership", amount: 159, day: 3, cat: "subscriptions", kind: "EXPENSE" },
    { name: "Maxis postpaid", amount: 68, day: 5, cat: "bills", kind: "EXPENSE" },
    { name: "Unifi fibre", amount: 129, day: 8, cat: "bills", kind: "EXPENSE" },
    { name: "Netflix", amount: 54.9, day: 12, cat: "subscriptions", kind: "EXPENSE" },
    { name: "Medical takaful", amount: 180, day: 15, cat: "health", kind: "EXPENSE" },
    { name: "Spotify Premium", amount: 17.9, day: 20, cat: "subscriptions", kind: "EXPENSE" },
    { name: "Salary", amount: 6800, day: 25, cat: "salary", kind: "INCOME" },
    { name: "PTPTN repayment", amount: 250, day: 28, cat: "education", kind: "EXPENSE" },
  ] as const;
  for (const b of billDefs) {
    let due = nextDue(b.day, start);
    let last: Date | null = null;
    const bill = await db.recurring.create({
      data: { userId, kind: b.kind, name: b.name, amount: b.amount, currency: "MYR", categoryId: cat[b.cat], dayOfMonth: b.day, startedOn: start },
    });
    while (due <= today) {
      rows.push({ kind: b.kind, amount: b.amount, currency: "MYR", cat: b.cat, note: b.name, date: due, recurringId: bill.id });
      last = due;
      due = nextDue(b.day, addDays(due, 1));
    }
    if (last) await db.recurring.update({ where: { id: bill.id }, data: { postedUntil: last } });
  }

  const tripStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 2, 9));
  const tripEnd = addDays(tripStart, 6);
  const curMonth = today.getUTCMonth();

  for (let d = start; d <= today; d = addDays(d, 1)) {
    const dow = d.getUTCDay();
    const weekend = dow === 0 || dow === 6;
    const dom = d.getUTCDate();
    const thisMonth = d.getUTCMonth() === curMonth && d.getUTCFullYear() === today.getUTCFullYear();
    const lift = thisMonth ? 1.08 : 1;
    const onTrip = d >= tripStart && d <= tripEnd;

    if (onTrip) {
      const i = Math.round((d.getTime() - tripStart.getTime()) / 86_400_000);
      const plan: [string, string, number][][] = [
        [["travel", "Hotel Shinjuku, 6 nights", 62400], ["transport", "Narita Express", 3070], ["food", "Ichiran ramen", 1280]],
        [["transport", "Suica top-up", 5000], ["food", "Tsukiji breakfast", 2400], ["shopping", "Uniqlo Ginza", 12900], ["food", "Starbucks Shibuya", 690]],
        [["travel", "teamLab Planets", 3800], ["food", "Sushi dinner", 7800], ["shopping", "Don Quijote", 8640]],
        [["travel", "Shinkansen to Kyoto", 14170], ["food", "Matcha & wagashi", 1650], ["travel", "Fushimi Inari omamori", 1000]],
        [["food", "Nishiki market", 3200], ["travel", "Arashiyama bamboo boat", 4100], ["food", "Kaiseki dinner", 11500]],
        [["travel", "Shinkansen to Tokyo", 14170], ["shopping", "Akihabara figure", 6800], ["food", "Yakiniku", 6400]],
        [["shopping", "Tokyo Banana gifts", 4320], ["food", "Airport bento", 1400]],
      ];
      for (const [c, note, amt] of plan[i] ?? []) add(d, c, note, amt, "JPY");
      continue;
    }

    if (chance(0.6)) add(d, "food", pick(["Nasi lemak", "Roti canai & teh tarik", "Kopi O & kaya toast", "Mee goreng mamak", "Nasi kerabu"]), between(5, 14) * lift);
    if (chance(weekend ? 0.55 : 0.85))
      add(d, "food", pick(["Nasi campur lunch", "Chicken rice", "Mamak lunch", "KFC", "McDonald's", "Sushi King", "Banana leaf rice", "Laksa", "Nasi ayam penyet"]), between(11, 30) * lift);
    if (!weekend && chance(0.45)) add(d, "food", pick(["ZUS Coffee latte", "Starbucks latte", "Tealive", "Kopi at office"]), between(7, 18) * lift);
    if (chance(weekend ? 0.7 : 0.35))
      add(d, "food", pick(["Dinner with friends", "Pizza night", "Steamboat", "GrabFood dinner", "Satay", "Thai food", "Burger bar"]), between(18, 85) * lift);

    if (chance(0.22)) add(d, "transport", pick(["Grab to KLCC", "Grab home", "Grab to office", "Grab to Bangsar"]), between(9, 36));
    if (!weekend && chance(0.35)) add(d, "transport", "MRT", between(2.5, 5.2));
    if (dow === 6 && chance(0.85)) add(d, "transport", "Petrol · Petronas", between(60, 95));
    if (chance(0.15)) add(d, "transport", "Parking", between(3, 12));
    if (dom === 2 || dom === 17) add(d, "transport", "Touch 'n Go reload", 50);

    if (dow === 0 || (dow === 3 && chance(0.5)))
      add(d, "groceries", pick(["Lotus's groceries", "Jaya Grocer", "99 Speedmart", "Pasar malam", "Village Grocer"]), between(25, 210));

    if (chance(0.07 * lift)) add(d, "shopping", pick(["Shopee order", "Uniqlo", "Mr DIY", "Watsons", "Lazada order", "Decathlon"]), between(15, 240));
    if (weekend && chance(0.22)) add(d, "entertainment", pick(["GSC movie", "Bowling", "Karaoke", "Escape room"]), between(18, 90));
    if (chance(0.025)) add(d, "health", pick(["Clinic visit", "Caring Pharmacy", "Dentist scaling"]), between(25, 140));
    if (dow === 5 && chance(0.6)) add(d, "giving", "Sedekah Jumaat", between(5, 20, 1));

    // Utility bill that changes each month, so it is not mistaken for a subscription.
    if (dom === 10) add(d, "bills", "TNB electricity", between(95, 165));
    if (dom === 26) add(d, "family", "Duit untuk mak ayah", pick([300, 400, 350, 500]));
    // Repeat payments the user never set up as bills: Spendly should notice these.
    if (dom === 6) add(d, "subscriptions", "iCloud+ 200GB", 11.9);
    if (dom === 14) add(d, "subscriptions", "Duolingo Super", 6.99, "USD");
    if (dom === 21) add(d, "subscriptions", "YouTube Premium", 23.9);
  }

  // One-offs.
  const m = (back: number, day: number) => {
    const y = today.getUTCFullYear();
    const mm = today.getUTCMonth() - back;
    const dt = new Date(Date.UTC(y, mm, 1));
    return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), Math.min(day, daysInMonth(dt.getUTCFullYear(), dt.getUTCMonth()))));
  };
  add(m(3, 4), "travel", "AirAsia KUL to Tokyo return", 1480);
  add(m(2, 3), "travel", "Travel insurance", 96);
  add(m(5, 19), "freelance", "Freelance website for a bakery", 1500, "MYR", "INCOME");
  add(m(3, 22), "freelance", "Freelance landing page", 900, "MYR", "INCOME");
  add(m(1, 11), "freelance", "Freelance dashboard fixes", 1200, "MYR", "INCOME");
  add(m(4, 8), "refunds", "Shopee refund", 39, "MYR", "INCOME");
  add(m(2, 28), "investments", "ASB dividend", 312.5, "MYR", "INCOME");
  add(m(4, 15), "entertainment", "Steam game", 19.99, "USD");
  add(m(1, 11), "shopping", "11.11 sale: running shoes", 289);
  add(m(5, 20), "giving", "Zakat pendapatan", 180);
  // This month: a big year-end sale, so the dashboard has something to say.
  if (today.getUTCDate() >= 12) {
    add(m(0, 12), "shopping", "Shopee 12.12 · air fryer", 389);
    add(m(0, 12), "shopping", "Shopee 12.12 · bedsheets", 129);
  }
  add(m(1, 22), "entertainment", "Concert ticket", 288);

  const data = rows
    .filter((x) => x.date <= today && x.date >= start)
    .map((x) => {
      const rate = rateBetween(x.currency, "MYR", rates);
      return {
        userId,
        kind: x.kind,
        amount: x.amount,
        currency: x.currency,
        amountBase: round(x.amount * rate, "MYR"),
        rate,
        categoryId: cat[x.cat],
        note: x.note,
        date: x.date,
        recurringId: x.recurringId ?? null,
      };
    });
  await db.transaction.createMany({ data });

  await db.budget.createMany({
    data: [
      ["food", 1700],
      ["groceries", 650],
      ["transport", 550],
      ["shopping", 400],
      ["entertainment", 350],
      ["subscriptions", 380],
    ].map(([k, amount]) => ({ userId, categoryId: cat[k as string], amount: amount as number })),
  });

  const goals = [
    { name: "Emergency fund", target: 20000, deadline: m(-9, 30), color: "#2563eb", icon: "shield", opening: 8000, monthly: 950 },
    { name: "Umrah 2027", target: 12000, deadline: m(-11, 30), color: "#0ca678", icon: "plane", opening: 1500, monthly: 400 },
    { name: "New laptop", target: 6000, deadline: null, color: "#f08c00", icon: "laptop", opening: 2000, monthly: 300 },
  ];
  for (const g of goals) {
    const deposits = [{ amount: g.opening, date: start }];
    for (let back = 5; back >= 0; back--) {
      const date = m(back, 26);
      if (date <= today) deposits.push({ amount: g.monthly, date });
    }
    await db.goal.create({
      data: { userId, name: g.name, target: g.target, deadline: g.deadline, color: g.color, icon: g.icon, deposits: { create: deposits } },
    });
  }

  await db.merchantRule.createMany({ data: [{ userId, keyword: "sedekah", categoryId: cat.giving, hits: 4 }] });
  return data.length;
}
