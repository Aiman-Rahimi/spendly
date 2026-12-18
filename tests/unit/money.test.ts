import { describe, expect, it } from "vitest";
import { formatMoney, round } from "@/lib/money";
import { BUILTIN_RATES, convert, rateBetween } from "@/lib/fx";

describe("money", () => {
  it("formats each currency with its own decimals", () => {
    expect(formatMoney(1234.5, "MYR")).toBe("RM\u00a01,234.50");
    expect(formatMoney(1200, "JPY")).toBe("¥1,200");
    expect(formatMoney(-5, "MYR", "en", { sign: true })).toBe("-RM\u00a05.00");
  });

  it("rounds to the smallest unit", () => {
    expect(round(0.1 + 0.2)).toBe(0.3);
    expect(round(1.005)).toBe(1.01);
    expect(round(1234.6, "JPY")).toBe(1235);
  });

  it("converts through the euro table both ways", () => {
    const r = rateBetween("JPY", "MYR", BUILTIN_RATES);
    expect(convert(1280, "JPY", "MYR", BUILTIN_RATES)).toBeCloseTo(1280 * r, 8);
    expect(convert(convert(100, "USD", "SGD", BUILTIN_RATES), "SGD", "USD", BUILTIN_RATES)).toBeCloseTo(100, 8);
    expect(rateBetween("MYR", "MYR", BUILTIN_RATES)).toBe(1);
  });
});
