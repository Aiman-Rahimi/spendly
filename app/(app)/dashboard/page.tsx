import Link from "next/link";
import { ArrowRight, CalendarClock, ChartNoAxesColumn, Gauge, ListOrdered, MessageCircle, Sparkles, Target } from "lucide-react";
import { getApp } from "@/lib/server-data";
import { budgetStatus, cumulative, currentPeriod, dueSoon, goalEta, heatmap, history, summary } from "@/lib/finance";
import { insights } from "@/lib/insights";
import { addDays, daysBetween, formatDay, formatMonth, shiftPeriod } from "@/lib/dates";
import { sum } from "@/lib/money";
import { serialTx } from "@/lib/data";
import { CashflowChart, CategoryBars, Heatmap, Ring, Spark, type CatRow } from "@/components/charts";
import { Greeting, Help, InlineQuickAdd, InsightCard, MoneyTicker, TxLine } from "@/components/bits";
import { CatIcon, Icon } from "@/components/Icon";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const { user, ledger: l, speak: s, locale } = await getApp();
  const { t } = s;
  const sm = summary(l);
  const p = currentPeriod(l);
  const prev = shiftPeriod(p, -1, l.monthStart);
  const hist = history(l, 6);
  const budgets = budgetStatus(l);
  const budgetTotal = budgets.length ? sum(budgets.map((b) => b.limit)) + sm.billsLeft + sm.fixed : null;
  const notes = insights(l, s).slice(0, 4);
  const soon = dueSoon(l, 14);
  const recent = l.txs.slice(0, 7).map(serialTx);
  // Last month up to the same day, so a bill on the 1st compares with last month's bill on the 1st.
  const prevSameDay = new Map<string, number>();
  const cutoff = addDays(prev.start, sm.elapsed - 1);
  for (const x of l.txs)
    if (x.kind === "EXPENSE" && x.date >= prev.start && x.date <= cutoff && x.date <= prev.end) prevSameDay.set(x.categoryId, (prevSameDay.get(x.categoryId) ?? 0) + x.amount);

  const sorted = [...sm.byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 6);
  const rest = sorted.slice(6);
  const catRows: CatRow[] = top.map(([id, v]) => {
    const c = l.cats.find((x) => x.id === id)!;
    return { id, label: s.cat(c), icon: c.icon, color: c.color, value: v, prev: prevSameDay.get(id) ?? 0, href: `/transactions?cat=${id}` };
  });
  if (rest.length)
    catRows.push({ id: "rest", label: `${t("cat.other")} (${rest.length})`, icon: "dot", color: "#868e96", value: sum(rest.map((r) => r[1])), prev: 0, href: "/transactions" });

  const empty = l.txs.length === 0;
  const spentDiff = sm.lastSameDay > 0 ? (sm.expense - sm.lastSameDay) / sm.lastSameDay : null;
  const monthPct = sm.elapsed / p.days;
  const usedPct = sm.expectedIncome > 0 ? Math.min(1, sm.expense / sm.expectedIncome) : 0;

  return (
    <div className="page">
      <header className="page-head rise">
        <div>
          <h1>
            <Greeting name={user.name} />
          </h1>
          <p>{t("dash.period", { month: formatMonth(p.label, locale), day: sm.elapsed, days: p.days })}</p>
        </div>
        <div className="page-actions">
          <Link href="/assistant" className="btn btn-ghost">
            <MessageCircle aria-hidden /> {t("nav.assistant")}
          </Link>
        </div>
      </header>

      <section className="card card-pad qa-card rise" style={{ animationDelay: "60ms" }} aria-label={t("quick.title")}>
        <InlineQuickAdd />
      </section>

      {empty ? (
        <section className="card card-pad empty-hero rise">
          <h2>{t("dash.empty.title")}</h2>
          <p className="muted">{t("dash.empty.body")}</p>
        </section>
      ) : null}

      <section className="kpis">
        <article className="card kpi kpi-hero rise" style={{ animationDelay: "100ms" }}>
          <div className="kpi-label">
            {t("dash.safe")} <Help text={t("dash.safe.help")} />
          </div>
          <MoneyTicker value={sm.safe} className="kpi-big num" />
          <p className="kpi-sub">{t("dash.safe.perDay", { amt: s.money(sm.safePerDay), days: sm.daysLeft })}</p>
          <div className="month-bar" aria-hidden>
            <span className="month-used" style={{ width: `${usedPct * 100}%` }} />
            <span className="month-now" style={{ left: `${monthPct * 100}%` }} />
          </div>
          <div className="month-legend faint">
            <span>
              {t("common.spent")} {s.pct(usedPct)}
            </span>
            <span>
              {formatDay(p.start, locale)} – {formatDay(p.end, locale)}
            </span>
          </div>
        </article>

        <article className="card kpi rise" style={{ animationDelay: "140ms" }}>
          <div className="kpi-label">{t("dash.income")}</div>
          <MoneyTicker value={sm.income} className="kpi-num num" />
          <div className="kpi-foot">
            <span className="kpi-sub">{sm.incomeLeft > 0 ? t("dash.income.expected", { amt: s.money(sm.incomeLeft) }) : " "}</span>
            <Spark values={hist.map((h) => h.income)} tone="good" />
          </div>
        </article>

        <article className="card kpi rise" style={{ animationDelay: "180ms" }}>
          <div className="kpi-label">{t("dash.spent")}</div>
          <MoneyTicker value={sm.expense} className="kpi-num num" />
          <div className="kpi-foot">
            <span className="kpi-sub">
              {spentDiff !== null ? (
                <span className={spentDiff > 0 ? "bad" : "good"}>
                  {spentDiff > 0 ? "▲" : "▼"} {t("dash.spent.vs", { pct: s.pct(Math.abs(spentDiff)) })}
                </span>
              ) : (
                " "
              )}
            </span>
            <Spark values={hist.map((h) => h.expense)} tone="accent" />
          </div>
        </article>

        <article className="card kpi rise" style={{ animationDelay: "220ms" }}>
          <div className="kpi-label">
            {t("dash.projected")} <Help text={t("dash.projected.help", { amt: s.money(sm.burn) })} />
          </div>
          <MoneyTicker value={sm.projected} sign className={`kpi-num num ${sm.projected < 0 ? "bad" : ""}`} />
          <div className="kpi-foot">
            <span className="kpi-sub">{t("dash.bills")}: <span className="num">{s.money(sm.billsLeft)}</span></span>
          </div>
        </article>
      </section>

      <section className="grid-2-1">
        <article className="card card-pad card-grow" data-reveal>
          <div className="card-head">
            <h2 className="card-title">
              <ChartNoAxesColumn aria-hidden /> {t("dash.flow.title")}
            </h2>
            <span className="num faint">{s.money(sm.expense)}</span>
          </div>
          <CashflowChart rows={cumulative(l).map((r) => ({ ...r }))} budget={budgetTotal} />
        </article>
        <article className="card card-pad" data-reveal style={{ ["--d" as string]: "80ms" }}>
          <div className="card-head">
            <h2 className="card-title">{t("dash.cats.title")}</h2>
            <Link href="/transactions" className="link">
              {t("common.seeAll")} <ArrowRight aria-hidden />
            </Link>
          </div>
          {catRows.length ? <CategoryBars rows={catRows} total={sm.expense} /> : <p className="faint">{t("common.none")}</p>}
        </article>
      </section>

      <section className="grid-2-1">
        <article className="card card-pad" data-reveal>
          <div className="card-head">
            <h2 className="card-title">
              <Sparkles aria-hidden /> {t("dash.insights.title")}
            </h2>
            <Link href="/insights" className="link">
              {t("common.seeAll")} <ArrowRight aria-hidden />
            </Link>
          </div>
          <div className="ins-list">
            {notes.length ? notes.map((x, i) => <InsightCard key={x.id} x={x} i={i} />) : <p className="faint">{t("ins.none")}</p>}
          </div>
        </article>
        <article className="card card-pad" data-reveal style={{ ["--d" as string]: "80ms" }}>
          <div className="card-head">
            <h2 className="card-title">
              <CalendarClock aria-hidden /> {t("dash.upcoming.title")}
            </h2>
            <Link href="/bills" className="link">
              {t("common.seeAll")} <ArrowRight aria-hidden />
            </Link>
          </div>
          {soon.length ? (
            <ol className="timeline">
              {soon.map(({ bill, due }) => {
                const c = l.cats.find((x) => x.id === bill.categoryId)!;
                const n = daysBetween(l.today, due);
                return (
                  <li key={bill.id + due.toISOString()}>
                    <span className="tl-date">
                      <b className="num">{due.getUTCDate()}</b>
                      <small>{formatDay(due, locale, { month: "short" })}</small>
                    </span>
                    <CatIcon icon={c.icon} color={c.color} size={30} />
                    <span className="tl-main">
                      <b>{bill.name}</b>
                      <small className="faint">{n === 1 ? t("dash.tomorrow") : t("dash.inDays", { n })}</small>
                    </span>
                    <span className={`num ${bill.kind === "INCOME" ? "good" : ""}`}>
                      {bill.kind === "INCOME" ? "+" : "−"}
                      {s.money(bill.amount)}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="faint">{t("dash.upcoming.none")}</p>
          )}
        </article>
      </section>

      <section className="grid-1-1">
        <article className="card card-pad" data-reveal>
          <div className="card-head">
            <h2 className="card-title">
              <Gauge aria-hidden /> {t("dash.budgets.title")}
            </h2>
            <Link href="/budgets" className="link">
              {t("common.seeAll")} <ArrowRight aria-hidden />
            </Link>
          </div>
          {budgets.length ? (
            <div className="mini-budgets">
              {budgets.slice(0, 6).map((b) => (
                <Link key={b.category.id} href="/budgets" className="mini-budget">
                  <Ring pct={b.pct} pace={monthPct} state={b.state} size={56} stroke={6}>
                    <Icon name={b.category.icon} size={16} />
                  </Ring>
                  <span>
                    <b>{s.cat(b.category)}</b>
                    <small className={b.left < 0 ? "bad" : "faint"}>
                      {b.left < 0 ? t("budgets.over", { amt: s.money(-b.left) }) : t("budgets.left", { amt: s.money(b.left) })}
                    </small>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="faint">{t("dash.budgets.none")}</p>
          )}
        </article>
        <article className="card card-pad" data-reveal style={{ ["--d" as string]: "80ms" }}>
          <div className="card-head">
            <h2 className="card-title">{t("dash.heat.title")}</h2>
          </div>
          <Heatmap days={heatmap(l, 18)} />
        </article>
      </section>

      <section className="grid-2-1">
        <article className="card card-pad" data-reveal>
          <div className="card-head">
            <h2 className="card-title">
              <ListOrdered aria-hidden /> {t("dash.recent.title")}
            </h2>
            <Link href="/transactions" className="link">
              {t("common.seeAll")} <ArrowRight aria-hidden />
            </Link>
          </div>
          <div className="tx-list">
            {recent.map((tx) => (
              <TxLine key={tx.id} tx={tx} />
            ))}
          </div>
        </article>
        <article className="card card-pad" data-reveal style={{ ["--d" as string]: "80ms" }}>
          <div className="card-head">
            <h2 className="card-title">
              <Target aria-hidden /> {t("dash.goals.title")}
            </h2>
            <Link href="/goals" className="link">
              {t("common.seeAll")} <ArrowRight aria-hidden />
            </Link>
          </div>
          <div className="mini-goals">
            {l.goals.length === 0 && <p className="faint">{t("goals.empty")}</p>}
            {l.goals.map((g) => {
              const pct = Math.min(1, g.saved / g.target);
              const e = goalEta(g, l.today);
              return (
                <Link href="/goals" key={g.id} className="mini-goal">
                  <span className="mini-goal-top">
                    <b>{g.name}</b>
                    <span className="num faint">{s.pct(pct)}</span>
                  </span>
                  <span className="bar">
                    <span className="bar-fill" style={{ width: `${pct * 100}%`, background: g.color }} />
                  </span>
                  <small className="faint">
                    {t("goals.saved", { saved: s.money(g.saved, { compact: true }), target: s.money(g.target, { compact: true }) })}
                    {e.eta && ` · ${formatDay(e.eta, locale, { month: "short", year: "numeric" })}`}
                  </small>
                </Link>
              );
            })}
          </div>
        </article>
      </section>
    </div>
  );
}
