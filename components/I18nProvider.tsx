"use client";
import { createContext, useContext, useMemo } from "react";
import { dictionaries, makeT, type Key, type Locale } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { formatDay } from "@/lib/dates";
import type { Speak } from "@/lib/insights";

type Ctx = { locale: Locale; currency: string; t: ReturnType<typeof makeT>; speak: Speak };
const I18n = createContext<Ctx | null>(null);

export function I18nProvider({ locale, currency, children }: { locale: Locale; currency: string; children: React.ReactNode }) {
  const value = useMemo<Ctx>(() => {
    const t = makeT(dictionaries[locale]);
    const pf = new Intl.NumberFormat(locale === "ms" ? "ms-MY" : "en-MY", { style: "percent", maximumFractionDigits: 0 });
    return {
      locale,
      currency,
      t,
      speak: {
        t,
        money: (n, o) => formatMoney(n, currency, locale, o),
        pct: (n) => pf.format(n),
        day: (d) => formatDay(d, locale),
        cat: (c) => (c.key ? t(`cat.${c.key}` as Key) : c.name),
      },
    };
  }, [locale, currency]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export function useI18n() {
  const v = useContext(I18n);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}
