import { describe, expect, it } from "vitest";
import { insights, subscriptionsFound } from "@/lib/insights";
import { bill, en, ledger, ms, tx } from "../ledger";

const months = ["2026-02", "2026-03", "2026-04", "2026-05"];

describe("insights", () => {
  it("finds a repeat payment that is not a bill yet, and ignores ones that are", () => {
    const l = ledger("2026-05-20", {
      txs: [
        ...months.map((m) => tx(`${m}-06`, "subscriptions", 11.9, "iCloud+ 200GB")),
        ...months.map((m) => tx(`${m}-12`, "subscriptions", 54.9, "Netflix")),
        // Coffee is frequent but not a subscription.
        ...months.flatMap((m) => [3, 9, 15].map((d) => tx(`${m}-${String(d).padStart(2, "0")}`, "food", 12, "Coffee"))),
      ],
      bills: [bill("Netflix", "subscriptions", 54.9, 12)],
    });
    expect(subscriptionsFound(l).map((s) => s.note)).toEqual(["iCloud+ 200GB"]);
  });

  it("does not call rent on the 1st a spike, but does flag a real one", () => {
    const back = ["2026-02", "2026-03", "2026-04"];
    const l = ledger("2026-05-10", {
      txs: [
        ...[...back, "2026-05"].map((m) => tx(`${m}-01`, "housing", 1200, "Rent", { recurringId: "b-Rent" })),
        ...back.map((m) => tx(`${m}-15`, "shopping", 150)),
        tx("2026-05-08", "shopping", 600, "New phone case and more"),
        ...back.flatMap((m) => Array.from({ length: 20 }, (_, i) => tx(`${m}-${String(i + 1).padStart(2, "0")}`, "food", 25))),
        ...Array.from({ length: 10 }, (_, i) => tx(`2026-05-${String(i + 1).padStart(2, "0")}`, "food", 25)),
      ],
    });
    const ids = insights(l, en).map((x) => x.id);
    expect(ids).toContain("spike-c-shopping");
    expect(ids).not.toContain("spike-c-housing");
  });

  it("speaks Malay when asked", () => {
    const l = ledger("2026-05-20", { txs: months.map((m) => tx(`${m}-06`, "subscriptions", 11.9, "iCloud+")) });
    const sub = insights(l, ms).find((x) => x.id.startsWith("sub-"))!;
    expect(sub.title).toContain("nampak macam langganan");
  });
});

