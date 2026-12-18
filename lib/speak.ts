import { formatDay } from "./dates";
import { dictionaries, makeT, type Key, type Locale } from "./i18n";
import type { Speak } from "./insights";
import { formatMoney } from "./money";

export function makeSpeak(locale: Locale, currency: string): Speak {
  const t = makeT(dictionaries[locale]);
  const pf = new Intl.NumberFormat(locale === "ms" ? "ms-MY" : "en-MY", { style: "percent", maximumFractionDigits: 0 });
  return {
    t,
    money: (n, opts) => formatMoney(n, currency, locale, opts),
    pct: (n) => pf.format(n),
    day: (d) => formatDay(d, locale),
    cat: (c) => (c.key ? t(`cat.${c.key}` as Key) : c.name),
  };
}
