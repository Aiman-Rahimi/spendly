import { describe, expect, it } from "vitest";
import { parseQuickAdd, ruleKeyword } from "@/lib/parse";
import { fromYmd, ymd } from "@/lib/dates";

// Friday 18 December 2026.
const today = fromYmd("2026-12-18");
const p = (s: string, currency = "MYR") => parseQuickAdd(s, { today, currency });

describe("quick add parser", () => {
  it.each([
    ["nasi lemak 8.50", 8.5, "MYR", "food", "Nasi lemak"],
    ["grab rm23 semalam", 23, "MYR", "transport", "Grab"],
    ["RM 1,250 rent", 1250, "MYR", "housing", "Rent"],
    ["Starbucks latte 18,90", 18.9, "MYR", "food", "Starbucks latte"],
    ["¥1200 ramen", 1200, "JPY", "food", "Ramen"],
    ["coffee 4.50 usd", 4.5, "USD", "food", "Coffee"],
    ["£3.20 tube oyster", 3.2, "GBP", "transport", "Tube oyster"],
    ["99 speedmart 45.20", 45.2, "MYR", "groceries", "99 speedmart"],
    ["tnb bill 132.40", 132.4, "MYR", "bills", "Tnb bill"],
    ["flight to tokyo 1.2k", 1200, "MYR", "travel", "Flight to tokyo"],
  ])("%s", (input, amount, currency, category, note) => {
    const r = p(input);
    expect(r.amount).toBe(amount);
    expect(r.currency).toBe(currency);
    expect(r.categoryKey).toBe(category);
    expect(r.kind).toBe("EXPENSE");
    expect(r.note).toBe(note);
  });

  it("reads income in English and Malay", () => {
    expect(p("gaji 4500")).toMatchObject({ kind: "INCOME", amount: 4500, categoryKey: "salary" });
    expect(p("freelance client paid 800")).toMatchObject({ kind: "INCOME", categoryKey: "freelance" });
    expect(p("refund shopee 39")).toMatchObject({ kind: "INCOME", categoryKey: "refunds" });
    expect(p("+250 sold old phone")).toMatchObject({ kind: "INCOME", amount: 250 });
  });

  it("reads dates", () => {
    expect(ymd(p("lunch 12 yesterday").date)).toBe("2026-12-17");
    expect(ymd(p("lunch 12 semalam").date)).toBe("2026-12-17");
    expect(ymd(p("movie 30 3 days ago").date)).toBe("2026-12-15");
    expect(ymd(p("dinner 40 on monday").date)).toBe("2026-12-14");
    expect(ymd(p("dinner 40 last friday").date)).toBe("2026-12-11");
    expect(ymd(p("parking 5 12/12").date)).toBe("2026-12-12");
    expect(ymd(p("hotel 300 2 dec").date)).toBe("2026-12-02");
    expect(ymd(p("clinic 60").date)).toBe("2026-12-18");
    // A date later in the year means last year.
    expect(ymd(p("hotel 300 28 dec").date)).toBe("2025-12-28");
  });

  it("does not take the date for the amount", () => {
    const r = p("parking 12/12 5");
    expect(r.amount).toBe(5);
    expect(r.categoryKey).toBe("transport");
  });

  it("spots monthly items", () => {
    const r = p("netflix 54.90 monthly");
    expect(r).toMatchObject({ recurring: true, categoryKey: "subscriptions", amount: 54.9, note: "Netflix" });
    expect(p("sewa bilik 600 setiap bulan")).toMatchObject({ recurring: true, categoryKey: "housing" });
  });

  it("uses the base currency for a bare dollar sign where dollars are local", () => {
    expect(p("$12 lunch", "SGD").currency).toBe("SGD");
    expect(p("$12 lunch", "MYR").currency).toBe("USD");
  });

  it("leaves the amount empty when there is none", () => {
    const r = p("coffee");
    expect(r.amount).toBeNull();
    expect(r.categoryKey).toBe("food");
  });

  it("prefers what the user taught it", () => {
    const cats = [
      { id: "c-food", key: "food", name: "Food", kind: "EXPENSE" as const },
      { id: "c-work", key: null, name: "Work", kind: "EXPENSE" as const },
    ];
    const r = parseQuickAdd("grab 18", { today, currency: "MYR", categories: cats, rules: [{ keyword: "grab", categoryId: "c-work" }] });
    expect(r.categoryId).toBe("c-work");
  });

  it("marks the words it understood", () => {
    const input = "grab rm23 semalam";
    const r = p(input);
    const text = (t: string) => r.spans.filter((s) => s.type === t).map((s) => input.slice(s.start, s.end).trim());
    expect(text("amount")).toEqual(["rm23"]);
    expect(text("date")).toEqual(["semalam"]);
    expect(text("category")).toEqual(["grab"]);
  });

  it("picks a word to learn from", () => {
    expect(ruleKeyword("Grab to airport")).toBe("grab");
    expect(ruleKeyword("at the 7-eleven")).toBe("7-eleven");
    expect(ruleKeyword("12")).toBeNull();
  });
});
