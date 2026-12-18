import { describe, expect, it } from "vitest";
import { fromYmd, nextDue, periodFor, shiftPeriod, today, ymd } from "@/lib/dates";

describe("budget months", () => {
  it("runs a calendar month by default", () => {
    const p = periodFor(fromYmd("2026-02-14"));
    expect([ymd(p.start), ymd(p.end), p.days]).toEqual(["2026-02-01", "2026-02-28", 28]);
  });

  it("follows a pay day on the 25th, named after the month it mostly covers", () => {
    const p = periodFor(fromYmd("2026-12-03"), 25);
    expect([ymd(p.start), ymd(p.end), ymd(p.label).slice(0, 7)]).toEqual(["2026-11-25", "2026-12-24", "2026-12"]);
    const next = shiftPeriod(p, 1, 25);
    expect(ymd(next.start)).toBe("2026-12-25");
    expect(ymd(shiftPeriod(p, -2, 25).start)).toBe("2026-09-25");
  });

  it("puts a bill due on the 31st on the last day of short months", () => {
    expect(ymd(nextDue(31, fromYmd("2026-02-10")))).toBe("2026-02-28");
    expect(ymd(nextDue(31, fromYmd("2026-03-01")))).toBe("2026-03-31");
    expect(ymd(nextDue(5, fromYmd("2026-12-06")))).toBe("2027-01-05");
  });

  it("works out today in the visitor's time zone", () => {
    // 20:30 UTC on 17 Dec is already 18 Dec in Kuala Lumpur (UTC+8, offset -480).
    const now = new Date("2026-12-17T20:30:00Z");
    expect(ymd(today(now, -480))).toBe("2026-12-18");
    expect(ymd(today(now, 300))).toBe("2026-12-17");
  });
});
