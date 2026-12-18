import "server-only";
import { prisma } from "./prisma";
import { BUILTIN_RATES, type RateTable } from "./fx";
import { CURRENCIES } from "./money";
import { fromYmd, ymd } from "./dates";

const CODES = CURRENCIES.map((c) => c.code).filter((c) => c !== "EUR");

async function readStored(): Promise<RateTable | null> {
  const latest = await prisma.fxRate.findFirst({ orderBy: { date: "desc" }, select: { date: true } });
  if (!latest) return null;
  const rows = await prisma.fxRate.findMany({ where: { date: latest.date } });
  const rates: Record<string, number> = { EUR: 1 };
  for (const r of rows) rates[r.quote] = Number(r.rate);
  if (CODES.some((c) => !rates[c])) return null;
  return { rates, date: ymd(latest.date), source: "ecb" };
}

/**
 * Fetches the European Central Bank's daily reference rates from Frankfurter, a free public
 * service that needs no key or account. Stored once per day; any failure falls back quietly.
 */
async function refresh(): Promise<RateTable | null> {
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=EUR&symbols=${CODES.join(",")}`, {
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { date?: string; rates?: Record<string, number> };
    if (!body.date || !body.rates) return null;
    const date = fromYmd(body.date);
    const rows = CODES.filter((c) => typeof body.rates![c] === "number" && body.rates![c] > 0).map((quote) => ({
      date,
      quote,
      rate: body.rates![quote],
    }));
    if (rows.length !== CODES.length) return null;
    await prisma.fxRate.createMany({ data: rows, skipDuplicates: true });
    return { rates: { EUR: 1, ...Object.fromEntries(rows.map((r) => [r.quote, r.rate])) }, date: body.date, source: "ecb" };
  } catch {
    return null;
  }
}

let checkedOn: string | null = null;

export async function getRates(): Promise<RateTable> {
  const stored = await readStored();
  const todayKey = ymd(new Date());
  const live = process.env.FX_LIVE !== "false";
  // ECB publishes on working days, so a rate from the last few days is current.
  const fresh = stored?.date && Date.now() - fromYmd(stored.date).getTime() < 4 * 86_400_000;
  if (live && !fresh && checkedOn !== todayKey) {
    checkedOn = todayKey;
    const got = await refresh();
    if (got) return got;
  }
  return stored ?? { rates: BUILTIN_RATES, date: null, source: "builtin" };
}
