import { getApp } from "@/lib/server-data";
import { budgetStatus, currentPeriod, summary } from "@/lib/finance";
import { ymd } from "@/lib/dates";
import { BudgetsView } from "@/components/BudgetsView";

export const metadata = { title: "Budgets" };

export default async function Budgets() {
  const { ledger: l } = await getApp();
  const sm = summary(l);
  const p = currentPeriod(l);
  const rows = budgetStatus(l).map((b) => ({
    categoryId: b.category.id,
    limit: b.limit,
    spent: b.spent,
    projected: b.projected,
    overOn: b.overOn ? ymd(b.overOn) : null,
    state: b.state,
  }));
  return <BudgetsView rows={rows} pace={sm.elapsed / p.days} daysLeft={sm.daysLeft} />;
}
