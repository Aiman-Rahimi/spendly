/** Currencies Spendly understands. All are in the European Central Bank's daily reference rates. */
export const CURRENCIES = [
  { code: "MYR", symbol: "RM", decimals: 2 },
  { code: "SGD", symbol: "S$", decimals: 2 },
  { code: "USD", symbol: "$", decimals: 2 },
  { code: "EUR", symbol: "€", decimals: 2 },
  { code: "GBP", symbol: "£", decimals: 2 },
  { code: "JPY", symbol: "¥", decimals: 0 },
  { code: "KRW", symbol: "₩", decimals: 0 },
  { code: "CNY", symbol: "CN¥", decimals: 2 },
  { code: "THB", symbol: "฿", decimals: 2 },
  { code: "IDR", symbol: "Rp", decimals: 0 },
  { code: "PHP", symbol: "₱", decimals: 2 },
  { code: "INR", symbol: "₹", decimals: 2 },
  { code: "AUD", symbol: "A$", decimals: 2 },
  { code: "HKD", symbol: "HK$", decimals: 2 },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];
export const CURRENCY_CODES = CURRENCIES.map((c) => c.code) as unknown as [CurrencyCode, ...CurrencyCode[]];

export function isCurrency(code: string): code is CurrencyCode {
  return CURRENCIES.some((c) => c.code === code);
}

export function decimalsOf(code: string) {
  return CURRENCIES.find((c) => c.code === code)?.decimals ?? 2;
}

const tag = (locale: string) => (locale === "ms" ? "ms-MY" : "en-MY");

/** "RM 1,234.50", "¥1,200". Uses the locale's grouping, keeps the currency's own decimals. */
export function formatMoney(amount: number, currency: string, locale = "en", opts: { sign?: boolean; compact?: boolean } = {}) {
  const d = decimalsOf(currency);
  const f = new Intl.NumberFormat(tag(locale), {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: opts.compact ? 0 : d,
    maximumFractionDigits: opts.compact ? (Math.abs(amount) >= 1000 ? 1 : 0) : d,
    notation: opts.compact && Math.abs(amount) >= 1000 ? "compact" : "standard",
    signDisplay: opts.sign ? "exceptZero" : "auto",
  });
  // Some engines write "RM1,234.50", others put a space in; always use one no-break space.
  return f.format(amount).replace(/^([+\-−]?)RM\s*/u, "$1RM\u00a0");
}

/** Rounds to the currency's smallest unit, avoiding 0.1 + 0.2 style drift. */
export function round(amount: number, currency = "MYR") {
  const f = 10 ** decimalsOf(currency);
  return Math.round((amount + Number.EPSILON) * f) / f;
}

export function sum(values: number[]) {
  return values.reduce((a, b) => a + b, 0);
}
