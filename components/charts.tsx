"use client";
import { useMemo, useState } from "react";
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useI18n } from "./I18nProvider";
import { CatIcon } from "./Icon";
import { fromYmd, formatDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type FlowRow = { day: number; date: string; actual: number | null; last: number | null; forecast: number | null };

/** Running spend this month, last month at the same point, and the forecast to month end. */
export function CashflowChart({ rows, budget }: { rows: FlowRow[]; budget: number | null }) {
  const { t, locale, currency } = useI18n();
  const money = (n: number) => formatMoney(n, currency, locale, { compact: true });
  return (
    <div className="flow">
      <div className="legend" aria-hidden>
        <span>
          <i className="lg lg-actual" />
          {t("dash.flow.actual")}
        </span>
        <span>
          <i className="lg lg-forecast" />
          {t("dash.flow.forecast")}
        </span>
        <span>
          <i className="lg lg-last" />
          {t("dash.flow.last")}
        </span>
        {budget ? (
          <span>
            <i className="lg lg-budget" />
            {t("dash.flow.budget")}
          </span>
        ) : null}
      </div>
      <div className="flow-chart">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="flowFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-3)", fontSize: 11 }} interval="preserveStartEnd" minTickGap={24} />
            <YAxis tickLine={false} axisLine={false} width={64} tick={{ fill: "var(--ink-3)", fontSize: 11 }} tickFormatter={money} />
            {budget ? <ReferenceLine y={budget} stroke="var(--ink-3)" strokeDasharray="2 4" /> : null}
            <Tooltip
              cursor={{ stroke: "var(--line-2)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const r = payload[0].payload as FlowRow;
                return (
                  <div className="tip">
                    <b>{formatDay(fromYmd(r.date), locale, { weekday: "short", day: "numeric", month: "short" })}</b>
                    {r.actual !== null && (
                      <span>
                        <i className="lg lg-actual" />
                        {t("dash.flow.actual")} <em className="num">{formatMoney(r.actual, currency, locale)}</em>
                      </span>
                    )}
                    {r.forecast !== null && r.actual === null && (
                      <span>
                        <i className="lg lg-forecast" />
                        {t("dash.flow.forecast")} <em className="num">{formatMoney(r.forecast, currency, locale)}</em>
                      </span>
                    )}
                    {r.last !== null && (
                      <span>
                        <i className="lg lg-last" />
                        {t("dash.flow.last")} <em className="num">{formatMoney(r.last, currency, locale)}</em>
                      </span>
                    )}
                  </div>
                );
              }}
            />
            <Line dataKey="last" type="monotone" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
            <Area dataKey="actual" type="monotone" stroke="var(--accent)" strokeWidth={2} fill="url(#flowFill)" dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} animationDuration={1100} />
            <Line dataKey="forecast" type="monotone" stroke="var(--accent)" strokeWidth={2} strokeDasharray="5 5" dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} animationBegin={900} animationDuration={700} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export type CatRow = { id: string; label: string; icon: string; color: string; value: number; prev: number; href: string };

/** Spending by category as a ranked list: easier to read and compare than a pie. */
export function CategoryBars({ rows, total }: { rows: CatRow[]; total: number }) {
  const { t, locale, currency } = useI18n();
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="catbars">
      <div className="catbars-total">
        <span className="faint">{t("dash.cats.total")}</span>
        <b className="num">{formatMoney(total, currency, locale)}</b>
      </div>
      <ul>
        {rows.map((r, i) => {
          const change = r.prev > 0 ? (r.value - r.prev) / r.prev : null;
          return (
            <li key={r.id} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)} className={hover && hover !== r.id ? "dim" : ""}>
              <a href={r.href}>
                <span className="catbars-main">
                  <span className="catbars-top">
                    <span className="catbars-label">
                      <CatIcon color={r.color} /> {r.label}
                    </span>
                    <span className="num">{formatMoney(r.value, currency, locale)}</span>
                  </span>
                  <span className="catbars-track">
                    <span className="catbars-fill" style={{ width: `${(r.value / max) * 100}%`, animationDelay: `${i * 70}ms` }} />
                  </span>
                  <span className="catbars-sub faint">
                    {Math.round((r.value / Math.max(total, 1)) * 100)}%
                    {change !== null && Math.abs(change) >= 0.05 && (
                      <em className={change > 0 ? "bad" : "good"}>
                        {change > 0 ? "▲" : "▼"} {Math.abs(Math.round(change * 100))}%
                      </em>
                    )}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A ring that fills to a share; a tick marks where an even pace would be today. */
export function Ring({ pct, pace, state, size = 64, stroke = 7, children }: { pct: number; pace?: number; state: string; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const shown = Math.min(1, pct);
  const color = state === "over" ? "var(--bad)" : state === "risk" ? "var(--warn)" : state === "watch" ? "var(--warn)" : "var(--good)";
  const tickA = (pace ?? 0) * 2 * Math.PI - Math.PI / 2;
  return (
    <span className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bg-3)" strokeWidth={stroke} />
        <circle
          className="ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * shown} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ ["--c" as string]: c }}
        />
        {pace !== undefined && (
          <line
            x1={size / 2 + Math.cos(tickA) * (r - stroke / 2 - 2)}
            y1={size / 2 + Math.sin(tickA) * (r - stroke / 2 - 2)}
            x2={size / 2 + Math.cos(tickA) * (r + stroke / 2 + 2)}
            y2={size / 2 + Math.sin(tickA) * (r + stroke / 2 + 2)}
            stroke="var(--ink)"
            strokeWidth={2}
            strokeLinecap="round"
          />
        )}
      </svg>
      {children && <span className="ring-in">{children}</span>}
    </span>
  );
}

/** Daily spending calendar, Monday-first, one blue ramp from light to dark. */
export function Heatmap({ days }: { days: { date: string; value: number; future: boolean }[] }) {
  const { t, locale, currency } = useI18n();
  const [tip, setTip] = useState<{ i: number; x: number; y: number } | null>(null);
  const levels = useMemo(() => {
    const vals = days.filter((d) => d.value > 0).map((d) => d.value).sort((a, b) => a - b);
    const q = (p: number) => vals[Math.floor((vals.length - 1) * p)] ?? 0;
    return [q(0.25), q(0.5), q(0.75), q(0.92)];
  }, [days]);
  const level = (v: number) => (v <= 0 ? 0 : v <= levels[0] ? 1 : v <= levels[1] ? 2 : v <= levels[2] ? 3 : v <= levels[3] ? 4 : 5);
  const weeks = days.length / 7;
  const months: { col: number; label: string }[] = [];
  for (let w = 0; w < weeks; w++) {
    const d = fromYmd(days[w * 7].date);
    if (d.getUTCDate() <= 7) months.push({ col: w, label: formatDay(d, locale, { month: "short" }) });
  }
  return (
    <div className="heat" onMouseLeave={() => setTip(null)}>
      <div className="heat-months" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }} aria-hidden>
        {months.map((m) => (
          <span key={m.col} style={{ gridColumn: m.col + 1 }}>
            {m.label}
          </span>
        ))}
      </div>
      <div className="heat-grid" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }} role="img" aria-label={t("dash.heat.title")}>
        {days.map((d, i) => (
          <span
            key={d.date}
            className={`heat-cell l${level(d.value)}${d.future ? " future" : ""}`}
            style={{ gridColumn: Math.floor(i / 7) + 1, gridRow: (i % 7) + 1, animationDelay: `${Math.floor(i / 7) * 18}ms` }}
            onMouseEnter={(e) => {
              const box = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
              const me = e.currentTarget.getBoundingClientRect();
              setTip({ i, x: me.left - box.left + me.width / 2, y: me.top - box.top });
            }}
          />
        ))}
        {tip && !days[tip.i].future && (
          <span className="tip heat-tip" style={{ left: tip.x, top: tip.y }}>
            {t("dash.heat.tip", {
              date: formatDay(fromYmd(days[tip.i].date), locale, { weekday: "short", day: "numeric", month: "short" }),
              amt: formatMoney(days[tip.i].value, currency, locale),
            })}
          </span>
        )}
      </div>
      <div className="heat-key faint" aria-hidden>
        {t("dash.heat.less")}
        {[0, 1, 2, 3, 4, 5].map((l) => (
          <span key={l} className={`heat-cell l${l}`} />
        ))}
        {t("dash.heat.more")}
      </div>
    </div>
  );
}

/** Income against spending for recent months. */
export function HistoryChart({ rows }: { rows: { label: string; income: number; expense: number }[] }) {
  const { t, locale, currency } = useI18n();
  return (
    <div>
      <div className="legend" aria-hidden>
        <span>
          <i className="lg lg-income" />
          {t("common.income")}
        </span>
        <span>
          <i className="lg lg-expense" />
          {t("common.spent")}
        </span>
      </div>
      <div className="hist-chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-3)", fontSize: 11 }} />
            <YAxis tickLine={false} axisLine={false} width={60} tick={{ fill: "var(--ink-3)", fontSize: 11 }} tickFormatter={(n) => formatMoney(n, currency, locale, { compact: true })} />
            <Tooltip
              cursor={{ fill: "var(--bg-3)" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const r = payload[0].payload as { label: string; income: number; expense: number };
                return (
                  <div className="tip">
                    <b>{r.label}</b>
                    <span>
                      <i className="lg lg-income" />
                      {t("common.income")} <em className="num">{formatMoney(r.income, currency, locale)}</em>
                    </span>
                    <span>
                      <i className="lg lg-expense" />
                      {t("common.spent")} <em className="num">{formatMoney(r.expense, currency, locale)}</em>
                    </span>
                    <span>
                      {t("tx.net")} <em className={`num ${r.income - r.expense >= 0 ? "good" : "bad"}`}>{formatMoney(r.income - r.expense, currency, locale, { sign: true })}</em>
                    </span>
                  </div>
                );
              }}
            />
            <Bar dataKey="income" fill="var(--series-in)" radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="expense" fill="var(--series-out)" radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** A plain list of bars that grow in, with the value written at the end. */
export function MiniBars({ rows, format }: { rows: { label: string; value: number; color?: string; display?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1e-9, ...rows.map((r) => Math.abs(r.value)));
  return (
    <ul className="minibars">
      {rows.map((r, i) => (
        <li key={r.label + i}>
          <span className="minibars-label">{r.label}</span>
          <span className="minibars-track">
            <span
              className="minibars-fill"
              style={{ width: `${(Math.abs(r.value) / max) * 100}%`, background: r.color ?? "var(--accent)", animationDelay: `${i * 60}ms` }}
            />
          </span>
          <span className="num minibars-val">{r.display ?? format?.(r.value) ?? r.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** A small trend line for stat tiles. */
export function Spark({ values, tone = "accent", color: custom }: { values: number[]; tone?: "accent" | "good" | "bad"; color?: string }) {
  if (values.length < 2) return null;
  const w = 96;
  const h = 30;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / Math.max(1e-9, max - min)) * (h - 6)]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const color = custom ?? (tone === "good" ? "var(--good)" : tone === "bad" ? "var(--bad)" : "var(--accent)");
  const last = pts[pts.length - 1];
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
      <circle cx={last[0]} cy={last[1]} r={3} fill={color} stroke="var(--card)" strokeWidth={2} />
    </svg>
  );
}
