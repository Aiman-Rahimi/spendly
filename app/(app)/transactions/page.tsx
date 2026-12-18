import { getApp } from "@/lib/server-data";
import { serialTx } from "@/lib/data";
import { currentPeriod } from "@/lib/finance";
import { ymd } from "@/lib/dates";
import { TransactionsView } from "@/components/TransactionsView";

export const metadata = { title: "Transactions" };

export default async function Transactions({ searchParams }: { searchParams: Promise<{ cat?: string; q?: string }> }) {
  const { ledger: l } = await getApp();
  const sp = await searchParams;
  const p = currentPeriod(l);
  return (
    <TransactionsView
      txs={l.txs.map(serialTx)}
      monthStart={l.monthStart}
      periodStart={ymd(p.start)}
      initialCat={sp.cat ?? null}
      initialQ={sp.q ?? ""}
    />
  );
}
