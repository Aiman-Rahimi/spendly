/** Units of each currency per 1 euro. Used only until the day's reference rates are fetched. */
export const BUILTIN_RATES: Record<string, number> = {
  EUR: 1,
  USD: 1.16,
  MYR: 4.9,
  SGD: 1.5,
  GBP: 0.87,
  JPY: 180,
  KRW: 1700,
  CNY: 8.25,
  THB: 37.5,
  IDR: 19300,
  PHP: 68,
  INR: 103,
  AUD: 1.77,
  HKD: 9.05,
};

export type RateTable = { rates: Record<string, number>; date: string | null; source: "ecb" | "builtin" };

/** How many `to` you get for one `from`. */
export function rateBetween(from: string, to: string, table: Record<string, number>) {
  if (from === to) return 1;
  const a = table[from];
  const b = table[to];
  if (!a || !b) throw new Error(`No rate for ${from} or ${to}`);
  return b / a;
}

export function convert(amount: number, from: string, to: string, table: Record<string, number>) {
  return amount * rateBetween(from, to, table);
}
