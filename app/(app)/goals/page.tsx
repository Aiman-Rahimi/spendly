import { getApp } from "@/lib/server-data";
import { goalEta, goalMonthlyNeed } from "@/lib/finance";
import { ymd } from "@/lib/dates";
import { GoalsView } from "@/components/GoalsView";

export const metadata = { title: "Goals" };

export default async function Goals() {
  const { ledger: l } = await getApp();
  const goals = l.goals.map((g) => {
    const e = goalEta(g, l.today);
    return {
      id: g.id,
      name: g.name,
      target: g.target,
      saved: g.saved,
      color: g.color,
      icon: g.icon,
      deadline: g.deadline ? ymd(g.deadline) : null,
      eta: e.eta ? ymd(e.eta) : null,
      monthly: e.monthly,
      need: goalMonthlyNeed(g, l.today),
      onTrack: e.onTrack,
      done: e.done,
      // Saved balance at the end of each of the last eight months, for the little chart.
      trail: Array.from({ length: 8 }, (_, i) => {
        const end = new Date(Date.UTC(l.today.getUTCFullYear(), l.today.getUTCMonth() - 7 + i + 1, 0));
        return g.deposits.filter((d) => d.date <= end).reduce((a, d) => a + d.amount, 0);
      }),
    };
  });
  return <GoalsView goals={goals} />;
}
