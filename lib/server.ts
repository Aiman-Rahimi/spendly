import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { prisma } from "./prisma";
import { today } from "./dates";
import { dictionaries, isLocale, LOCALE_COOKIE, makeT, THEME_COOKIE, type Locale } from "./i18n";

export const TZ_COOKIE = "spendly_tz";

export const getLocale = cache(async (): Promise<Locale> => {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(c)) return c;
  const accept = (await headers()).get("accept-language") ?? "";
  return /^(ms|id)\b/i.test(accept) ? "ms" : "en";
});

export async function getT() {
  return makeT(dictionaries[await getLocale()]);
}

export async function getTheme(): Promise<"light" | "dark" | "system"> {
  const v = (await cookies()).get(THEME_COOKIE)?.value;
  return v === "light" || v === "dark" ? v : "system";
}

/** Today in the visitor's time zone (sent by the browser), Malaysia time until it is known. */
export async function getToday() {
  const raw = Number((await cookies()).get(TZ_COOKIE)?.value);
  const offset = Number.isFinite(raw) && Math.abs(raw) <= 14 * 60 ? raw : -480;
  return today(new Date(), offset);
}

export const getUser = cache(async () => {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return null;
  return prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, currency: true, monthStart: true, createdAt: true } });
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export const isDemo = (email: string) => email.endsWith("@demo.spendly.local");
