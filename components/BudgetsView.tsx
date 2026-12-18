"use client";
import { useState } from "react";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { useApp } from "./AppShell";
import { useI18n } from "./I18nProvider";
import { CatIcon, Icon } from "./Icon";
import { Ring } from "./charts";
import { setBudget, suggestBudgets } from "@/app/actions";
import { formatDay, fromYmd } from "@/lib/dates";
import { formatMoney, sum } from "@/lib/money";
import type { Key } from "@/lib/i18n";

type Row = { categoryId: string; limit: number; spent: number; projected: number; overOn: string | null; state: "ok" | "watch" | "risk" | "over" };

export function BudgetsView({ rows, pace, daysLeft }: { rows: Row[]; pace: number; daysLeft: number }) {
  const { t, speak, locale, currency } = useI18n();
  const { cats, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const money = (n: number) => formatMoney(n, currency, locale);
  const totalLimit = sum(rows.map((r) => r.limit));
  const totalSpent = sum(rows.map((r) => r.spent));
  const free = cats.filter((c) => c.kind === "EXPENSE" && !rows.some((r) => r.categoryId === c.id));

  return (
    <div className="page">
      <header className="page-head rise">
        <div>
          <h1>{t("budgets.title")}</h1>
          <p>{t("budgets.sub")}</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await suggestBudgets();
              setBusy(false);
              toast(r.ok ? { text: t("budgets.suggested") } : { text: t("common.error"), tone: "bad" });
            }}
          >
            {busy ? <span className="spinner" /> : <Wand2 aria-hidden />} {t("budgets.suggest")}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)} disabled={!free.length}>
            <Plus aria-hidden /> {t("budgets.add")}
          </button>
        </div>
      </header>

      {rows.length > 0 && (
        <section className="card card-pad budget-total rise" style={{ animationDelay: "60ms" }}>
          <Ring pct={totalSpent / Math.max(1, totalLimit)} pace={pace} state={totalSpent > totalLimit ? "over" : totalSpent / totalLimit > pace + 0.1 ? "watch" : "ok"} size={92} stroke={9}>
            <b className="num">{speak.pct(totalSpent / Math.max(1, totalLimit))}</b>
          </Ring>
          <div>
            <span className="kpi-label">{t("budgets.total")}</span>
            <p className="budget-total-num num">
              {money(totalSpent)} <span className="faint">/ {money(totalLimit)}</span>
            </p>
            <p className="faint">
              {t("budgets.left", { amt: money(Math.max(0, totalLimit - totalSpent)) })} · {t("common.perDay", { amt: money(Math.max(0, totalLimit - totalSpent) / daysLeft) })}
            </p>
          </div>
          <div className="pace-key faint">
            <span className="pace-tick" aria-hidden /> {t("budgets.pace")}: {t("budgets.pace.help")}
          </div>
        </section>
      )}

      {rows.length === 0 && (
        <section className="card card-pad empty-hero">
          <p className="muted">{t("budgets.none")}</p>
        </section>
      )}

      <section className="budget-grid">
        {rows.map((r, i) => (
          <BudgetCard key={r.categoryId} r={r} pace={pace} i={i} />
        ))}
      </section>

      {adding && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setAdding(false)}>
          <form
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t("budgets.add")}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const r = await setBudget(String(f.get("cat")), Number(f.get("amount")));
              if (r.ok) setAdding(false);
              else toast({ text: t("common.error"), tone: "bad" });
            }}
          >
            <div className="dialog-head">
              <h2>{t("budgets.add")}</h2>
            </div>
            <div className="dialog-body">
              <label className="field">
                <span>{t("budgets.pickCategory")}</span>
                <select className="select" name="cat">
                  {free.map((c) => (
                    <option key={c.id} value={c.id}>
                      {speak.cat(c)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>
                  {t("budgets.limit")} ({currency})
                </span>
                <input className="input num" name="amount" type="number" min="1" step="1" required autoFocus />
              </label>
            </div>
            <div className="dialog-foot">
              <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>
                {t("common.cancel")}
              </button>
              <button className="btn btn-primary">{t("common.save")}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function BudgetCard({ r, pace, i }: { r: Row; pace: number; i: number }) {
  const { t, speak, locale, currency } = useI18n();
  const { cats } = useApp();
  const c = cats.find((x) => x.id === r.categoryId)!;
  const [limit, setLimit] = useState(r.limit);
  const [saving, setSaving] = useState(false);
  const money = (n: number) => formatMoney(n, currency, locale);
  const pct = r.spent / Math.max(1, limit);
  const state = r.spent > limit ? "over" : r.projected > limit ? "risk" : pct > pace + 0.1 ? "watch" : "ok";
  const badge = state === "over" ? "bad" : state === "risk" || state === "watch" ? "warn" : "good";
  const max = Math.max(r.limit * 2, r.spent * 1.5, 100);
  const step = max > 5000 ? 50 : 10;

  const commit = async (v: number) => {
    if (v === r.limit) return;
    setSaving(true);
    await setBudget(r.categoryId, v);
    setSaving(false);
  };

  return (
    <article className={`card budget-card state-${state}`} data-reveal style={{ ["--d" as string]: `${i * 60}ms` }}>
      <div className="budget-top">
        <CatIcon icon={c.icon} color={c.color} size={36} />
        <div className="budget-name">
          <b>{speak.cat(c)}</b>
          <span className={`badge ${badge}`}>{t(`budgets.state.${state}` as Key)}</span>
        </div>
        <button type="button" className="icon-btn" aria-label={t("budgets.remove")} title={t("budgets.remove")} onClick={() => setBudget(r.categoryId, null)}>
          <Trash2 />
        </button>
      </div>
      <div className="budget-mid">
        <Ring pct={pct} pace={pace} state={state} size={104} stroke={10}>
          <b className="num ring-pct">{speak.pct(pct)}</b>
        </Ring>
        <div className="budget-figs">
          <span className="num budget-spent">{money(r.spent)}</span>
          <span className="faint num">
            {t("common.of")} {money(limit)}
          </span>
          <span className={r.spent > limit ? "bad" : "muted"}>{r.spent > limit ? t("budgets.over", { amt: money(r.spent - limit) }) : t("budgets.left", { amt: money(limit - r.spent) })}</span>
        </div>
      </div>
      <div className="budget-bar" aria-hidden>
        <span className="budget-bar-fill" style={{ width: `${Math.min(1, pct) * 100}%` }} />
        <span className="budget-bar-proj" style={{ width: `${Math.min(1, r.projected / Math.max(1, limit)) * 100}%` }} />
        <span className="budget-bar-pace" style={{ left: `${pace * 100}%` }} />
      </div>
      <p className="budget-note faint">
        <Icon name="trend-up" size={13} /> {t("budgets.projected", { amt: money(r.projected) })}
        {r.overOn && state !== "over" && <> · {t("budgets.overOn", { date: formatDay(fromYmd(r.overOn), locale) })}</>}
      </p>
      <label className="budget-edit">
        <span className="faint">{t("budgets.limit")}</span>
        <input
          type="range"
          min={step}
          max={max}
          step={step}
          value={limit}
          onChange={(e) => setLimit(Number(e.target.value))}
          onPointerUp={() => commit(limit)}
          onKeyUp={() => commit(limit)}
          aria-label={`${t("budgets.limit")}: ${speak.cat(c)}`}
        />
        <span className="num">{saving ? <span className="spinner" /> : money(limit)}</span>
      </label>
    </article>
  );
}
