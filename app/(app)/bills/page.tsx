import { getApp } from "@/lib/server-data";
import { currentPeriod } from "@/lib/finance";
import { subscriptionsFound } from "@/lib/insights";
import { addDays, nextDue, ymd } from "@/lib/dates";
import { BillsView } from "@/components/BillsView";

export const metadata = { title: "Bills & income" };

export default async function Bills() {
  const { ledger: l } = await getApp();
  const p = currentPeriod(l);
  const bills = l.bills.map((b) => ({ ...b, next: ymd(nextDue(b.dayOfMonth, addDays(l.today, 1))) }));
  const found = subscriptionsFound(l).map((f) => ({ ...f }));
  return <BillsView bills={bills} found={found} periodStart={ymd(p.start)} periodDays={p.days} />;
}
