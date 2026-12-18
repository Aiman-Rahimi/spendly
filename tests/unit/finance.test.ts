import { describe, expect, it } from "vitest";
import { budgetStatus, goalEta, summary, upcoming } from "@/lib/finance";
import { fromYmd, ymd } from "@/lib/dates";
import { bill, ledger, tx } from "../ledger";

describe("month summary", () => {
  // 10 days into a 30-day June: RM 30 a day on food, rent paid, salary still to come.
  const txs = [
    ...Array.from({ length: 10 }, (_, i) => tx(`2026-06-${String(i + 1).padStart(2, "0")}`, "food", 30)),
    tx("2026-06-01", "housing", 1000, "Rent", { recurringId: "b-Rent" }),
  ];
  const l = ledger("2026-06-10", {
    txs,
    bills: [bill("Rent", "housing", 1000, 1), bill("Salary", "salary", 5000, 25), bill("Phone", "bills", 50, 20)],
  });
  const s = summary(l);

  it("adds up what has happened", () => {
    expect(s.expense).toBe(1300);
    expect(s.fixed).toBe(1000);
    expect(s.flexible).toBe(300);
    expect(s.elapsed).toBe(10);
    expect(s.daysLeft).toBe(21);
  });

  it("counts bills and income still to come this month", () => {
    expect(upcoming(l).map((u) => [u.bill.name, ymd(u.due)])).toEqual([
      ["Phone", "2026-06-20"],
      ["Salary", "2026-06-25"],
    ]);
    expect(s.billsLeft).toBe(50);
    expect(s.expectedIncome).toBe(5000);
  });

  it("forecasts from the everyday pace, not from rent", () => {
    expect(s.burn).toBeCloseTo(30, 6);
    // 1300 so far + 50 phone + 30/day for the 20 days after today.
    expect(s.projectedSpend).toBeCloseTo(1300 + 50 + 30 * 20, 6);
    expect(s.projected).toBeCloseTo(5000 - 1950, 6);
    expect(s.safe).toBeCloseTo(5000 - 1300 - 50, 6);
  });

  it("does not count a bill twice once it has been posted", () => {
    const posted = ledger("2026-06-10", { ...l, txs: [...txs, tx("2026-06-20", "bills", 50, "Phone", { recurringId: "b-Phone" })] });
    expect(upcoming(posted).map((u) => u.bill.name)).toEqual(["Salary"]);
  });
});

describe("budgets", () => {
  it("flags one that is over, one heading over and one that is fine", () => {
    const l = ledger("2026-06-10", {
      txs: [tx("2026-06-02", "shopping", 500), tx("2026-06-05", "food", 400), tx("2026-06-06", "transport", 50)],
      budgets: [
        { categoryId: "c-shopping", amount: 300 },
        { categoryId: "c-food", amount: 900 },
        { categoryId: "c-transport", amount: 600 },
      ],
    });
    const by = Object.fromEntries(budgetStatus(l).map((b) => [b.category.key, b]));
    expect(by.shopping.state).toBe("over");
    expect(by.food.state).toBe("risk");
    expect(ymd(by.food.overOn!)).toBe("2026-06-23");
    expect(by.transport.state).toBe("ok");
  });
});

describe("goals", () => {
  it("estimates the finish date from the last three months of deposits", () => {
    const g = {
      id: "g", name: "Fund", target: 3000, saved: 1200, deadline: fromYmd("2026-09-30"), color: "#000", icon: "piggy",
      deposits: [300, 300, 300].map((amount, i) => ({ amount, date: fromYmd(`2026-0${4 + i}-26`) })).concat([{ amount: 300, date: fromYmd("2026-01-01") }]),
    };
    const e = goalEta(g, fromYmd("2026-06-30"));
    expect(e.monthly).toBe(300);
    // 1800 left at 300 a month: six months of 30.44 days.
    expect(ymd(e.eta!)).toBe("2026-12-30");
    expect(e.onTrack).toBe(false);
  });
});
