import { describe, expect, it } from "vitest";
import { ask } from "@/lib/ask";
import { bill, en, ledger, ms, tx } from "../ledger";

const l = ledger("2026-06-10", {
  txs: [
    tx("2026-05-03", "food", 40, "Dinner"),
    tx("2026-05-20", "food", 60, "Steamboat"),
    tx("2026-05-21", "transport", 25, "Grab"),
    tx("2026-06-02", "food", 30, "Lunch"),
    tx("2026-05-25", "salary", 4000, "Salary"),
  ],
  bills: [bill("Salary", "salary", 4000, 25), bill("Phone", "bills", 50, 20)],
});

describe("Ask Spendly", () => {
  it("answers spending in a category for last month, in English and Malay", () => {
    const a = ask("How much did I spend on food last month?", l, en);
    expect(a.intent).toBe("category");
    expect(a.text).toContain("RM\u00a0100.00");
    const b = ask("berapa belanja makan bulan lepas", l, ms, "ms");
    expect(b.intent).toBe("category");
    expect(b.text).toContain("RM\u00a0100.00");
    expect(b.text).toContain("bulan lepas");
  });

  it("says yes or no to a purchase from what is safe to spend", () => {
    // Safe = 4000 expected - 30 spent - 50 phone = 3920.
    expect(ask("can I afford RM800?", l, en).text).toMatch(/^Yes/);
    expect(ask("mampu ke beli 5000", l, ms, "ms").text).toMatch(/^Tidak/);
    expect(ask("can I afford it?", l, en).text).toContain("How much");
  });

  it("knows bills, daily allowance and the forecast", () => {
    expect(ask("what are my subscriptions", l, en).intent).toBe("bills");
    expect(ask("boleh belanja berapa sehari", l, ms, "ms").intent).toBe("daily");
    expect(ask("how will this month end?", l, en).intent).toBe("forecast");
  });

  it("admits when it does not understand", () => {
    expect(ask("what is the meaning of life", l, en).intent).toBe("unknown");
  });
});
