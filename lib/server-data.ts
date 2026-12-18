import "server-only";
import { cache } from "react";
import { prisma } from "./prisma";
import { getRates } from "./fx-server";
import { loadLedger } from "./data";
import { getLocale, getToday, requireUser } from "./server";
import { makeSpeak } from "./speak";

/** Everything a signed-in page needs, loaded once per request. */
export const getApp = cache(async () => {
  const user = await requireUser();
  const [today, fx, locale] = await Promise.all([getToday(), getRates(), getLocale()]);
  const ledger = await loadLedger(user, today, fx);
  return { user, today, fx, locale, ledger, speak: makeSpeak(locale, user.currency) };
});

export const getRules = cache(async (userId: string) =>
  prisma.merchantRule.findMany({ where: { userId }, include: { category: true }, orderBy: { updatedAt: "desc" } }),
);
