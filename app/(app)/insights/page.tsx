import { Sparkles } from "lucide-react";
import { getApp } from "@/lib/server-data";
import { currentPeriod, history, totals } from "@/lib/finance";
import { insights } from "@/lib/insights";
import { addDays, formatDay, formatMonth, inPeriod, ymd } from "@/lib/dates";
import { sum } from "@/lib/money";
import { HistoryChart, MiniBars } from "@/components/charts";
import { InsightCard } from "@/components/bits";
import { CatIcon } from "@/components/Icon";

export const metadata = { title: "Insights" };

export default async function Insights() {
  const { ledger: l, speak: s, locale } = await getApp();
  const { t } = s;
  const p = currentPeriod(l);
  const all = insights(l, s);
  const tt = totals(l, p);
  const inMonth = l.txs.filter((x) => inPeriod(x.date, p) && x.kind === "EXPENSE");
  const elapsed = Math.round((l.today.getTime() - p.start.getTime()) / 864e5) + 1;
  const spentDays = new Set(inMonth.filter((x) => !x.recurringId).map((x) => ymd(x.date)));
  const noSpend = elapsed - spentDays.size;
  const biggest = [...inMonth].sort((a, b) => b.amount - a.amount)[0];
  const topCat = [...tt.byCategory.entries()].sort((a, b) => b[1] - a[1])[0];
  const merchants = new Map<string, { n: number; note: string }>();
  for (const x of inMonth) {
    const k = x.note.trim().toLowerCase();
    if (!k) continue;
    const m = merchants.get(k) ?? { n: 0, note: x.note };
    merchants.set(k, { n: m.n + 1, note: m.note });
  }
  const topMerchant = [...merchants.values()].sort((a, b) => b.n - a.n)[0];

  // Average flexible spend by weekday over 12 weeks, Monday first.
  const since = addDays(l.today, -84);
  const wd = Array.from({ length: 7 }, () => 0);
  for (const x of l.txs) if (x.kind === "EXPENSE" && !x.recurringId && x.date > since) wd[(x.date.getUTCDay() + 6) % 7] += x.amount / 12;
  const wdNames = Array.from({ length: 7 }, (_, i) => formatDay(addDays(new Date(Date.UTC(2024, 0, 1)), i), locale, { weekday: "short" }));
  const maxWd = Math.max(...wd);

  const hist = history(l, 6).map((h) => ({ label: formatDay(h.period.label, locale, { month: "short" }), income: h.income, expense: h.expense }));
  const topC = topCat ? l.cats.find((c) => c.id === topCat[0]) : null;

  return (
    <div className="page">
      <header className="page-head rise">
        <div>
          <h1>{t("ins.title")}</h1>
          <p>{t("ins.sub")}</p>
        </div>
      </header>

      <section className="card card-pad story rise" style={{ animationDelay: "60ms" }}>
        <h2 className="story-title">
          <span className="serif">{t("ins.story", { month: formatMonth(p.label, locale, false) })}</span>
        </h2>
        <div className="story-grid">
          <div className="story-stat">
            <small>{t("ins.story.top")}</small>
            <b>
              {topC && <CatIcon icon={topC.icon} color={topC.color} size={26} />} {topC ? s.cat(topC) : "—"}
            </b>
            <span className="num faint">{topCat ? s.money(topCat[1]) : ""}</span>
          </div>
          <div className="story-stat">
            <small>{t("ins.story.count")}</small>
            <b className="num">{inMonth.length}</b>
            <span className="num faint">{s.money(tt.expense)}</span>
          </div>
          <div className="story-stat">
            <small>{t("ins.story.avg")}</small>
            <b className="num">{s.money(sum(inMonth.filter((x) => !x.recurringId).map((x) => x.amount)) / elapsed)}</b>
            <span className="faint">{t("ins.story.perDayLabel")}</span>
          </div>
          <div className="story-stat">
            <small>{t("ins.story.noSpend")}</small>
            <b className="num">{noSpend}</b>
            <span className="faint">/ {elapsed}</span>
          </div>
          <div className="story-stat">
            <small>{t("ins.story.biggest")}</small>
            <b className="num">{biggest ? s.money(biggest.amount) : "—"}</b>
            <span className="faint ellipsis">{biggest?.note}</span>
          </div>
          <div className="story-stat">
            <small>{t("ins.story.merchant")}</small>
            <b className="ellipsis">{topMerchant?.note ?? "—"}</b>
            <span className="faint num">{topMerchant ? `${topMerchant.n}×` : ""}</span>
          </div>
        </div>
      </section>

      <div className="grid-2-1">
        <section className="card card-pad" data-reveal>
          <div className="card-head">
            <h2 className="card-title">
              <Sparkles aria-hidden /> {t("dash.insights.title")}
            </h2>
            <span className="badge accent">{all.length}</span>
          </div>
          <div className="ins-list">
            {all.length ? all.map((x, i) => <InsightCard key={x.id} x={x} i={i} />) : <p className="faint">{t("ins.none")}</p>}
          </div>
        </section>
        <div className="stack">
          <section className="card card-pad" data-reveal>
            <div className="card-head">
              <h2 className="card-title">{t("ins.history")}</h2>
            </div>
            <HistoryChart rows={hist} />
          </section>
          <section className="card card-pad" data-reveal>
            <div className="card-head">
              <h2 className="card-title">{t("ins.weekday")}</h2>
            </div>
            <MiniBars rows={wd.map((v, i) => ({ label: wdNames[i], value: v, display: s.money(v, { compact: true }), color: v === maxWd ? "var(--accent)" : "var(--accent-line)" }))} />
          </section>
        </div>
      </div>
    </div>
  );
}
