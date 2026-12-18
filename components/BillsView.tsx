"use client";
import { useState } from "react";
import { Pause, Play, Plus, Repeat, Trash2, X } from "lucide-react";
import { useApp } from "./AppShell";
import { useI18n } from "./I18nProvider";
import { CatIcon } from "./Icon";
import { deleteBill, saveBill, toggleBill } from "@/app/actions";
import { addDays, formatDay, fromYmd } from "@/lib/dates";
import { CURRENCIES, formatMoney, sum } from "@/lib/money";
import type { Bill } from "@/lib/finance";
import type { KindName } from "@/lib/categories";

type B = Bill & { next: string };
type Found = { key: string; note: string; amount: number; months: number; categoryId: string; dayOfMonth: number };
type Draft = { id?: string; kind: KindName; name: string; amount: number | ""; currency: string; categoryId: string; dayOfMonth: number };

export function BillsView({ bills, found, periodStart, periodDays }: { bills: B[]; found: Found[]; periodStart: string; periodDays: number }) {
  const { t, locale, currency } = useI18n();
  const { cats, today, toast } = useApp();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [hoverDay, setHoverDay] = useState<number | null>(null);
  const money = (n: number) => formatMoney(n, currency, locale);
  const active = bills.filter((b) => b.active);
  const out = sum(active.filter((b) => b.kind === "EXPENSE").map((b) => b.amount));
  const inn = sum(active.filter((b) => b.kind === "INCOME").map((b) => b.amount));
  const start = fromYmd(periodStart);
  const todayIdx = Math.round((fromYmd(today).getTime() - start.getTime()) / 864e5);

  const fresh = (kind: KindName = "EXPENSE"): Draft => ({
    kind,
    name: "",
    amount: "",
    currency,
    categoryId: cats.find((c) => c.kind === kind && c.key === (kind === "EXPENSE" ? "subscriptions" : "salary"))?.id ?? cats[0].id,
    dayOfMonth: fromYmd(today).getUTCDate(),
  });

  const days = Array.from({ length: periodDays }, (_, i) => {
    const d = addDays(start, i);
    const dom = d.getUTCDate();
    const last = addDays(d, 1).getUTCDate() === 1;
    const due = active.filter((b) => b.dayOfMonth === dom || (last && b.dayOfMonth > dom));
    return { i, d, due };
  });

  const section = (kind: KindName) => {
    const list = bills.filter((b) => b.kind === kind).sort((a, b) => a.dayOfMonth - b.dayOfMonth);
    if (!list.length) return null;
    return (
      <section className="card card-pad" data-reveal>
        <div className="card-head">
          <h2 className="card-title">{kind === "EXPENSE" ? t("bills.monthly.out") : t("bills.monthly.in")}</h2>
          <span className={`num ${kind === "INCOME" ? "good" : ""}`}>{money(kind === "EXPENSE" ? out : inn)}</span>
        </div>
        <ul className="bill-list">
          {list.map((b) => {
            const c = cats.find((x) => x.id === b.categoryId)!;
            return (
              <li key={b.id} className={`${b.active ? "" : "paused"}${hoverDay !== null && days[hoverDay]?.due.some((x) => x.id === b.id) ? " lit" : ""}`}>
                <button type="button" className="bill-main" onClick={() => setDraft({ id: b.id, kind: b.kind, name: b.name, amount: b.original, currency: b.currency, categoryId: b.categoryId, dayOfMonth: b.dayOfMonth })}>
                  <CatIcon icon={c.icon} color={c.color} size={36} />
                  <span className="bill-text">
                    <b>{b.name}</b>
                    <small className="faint">
                      {t("bills.day.short", { n: b.dayOfMonth })} · {b.active ? t("bills.next", { date: formatDay(fromYmd(b.next), locale) }) : t("bills.paused")}
                    </small>
                  </span>
                  <span className="bill-amt">
                    <b className={`num ${b.kind === "INCOME" ? "good" : ""}`}>{formatMoney(b.original, b.currency, locale)}</b>
                    <small className="faint num">{t("bills.yearly", { amt: formatMoney(b.amount * 12, currency, locale, { compact: true }) })}</small>
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={async () => {
                    await toggleBill(b.id);
                  }}
                  aria-label={b.active ? t("bills.pause") : t("bills.resume")}
                  title={b.active ? t("bills.pause") : t("bills.resume")}
                >
                  {b.active ? <Pause /> : <Play />}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };

  return (
    <div className="page">
      <header className="page-head rise">
        <div>
          <h1>{t("bills.title")}</h1>
          <p>{t("bills.sub")}</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-primary" onClick={() => setDraft(fresh())}>
            <Plus aria-hidden /> {t("bills.add")}
          </button>
        </div>
      </header>

      <section className="card card-pad rise" style={{ animationDelay: "60ms" }}>
        <div className="card-head">
          <h2 className="card-title">{t("bills.calendar")}</h2>
          <span className="bill-sums">
            <span className="num">−{money(out)}</span>
            <span className="num good">+{money(inn)}</span>
          </span>
        </div>
        <div className="bill-cal" onMouseLeave={() => setHoverDay(null)}>
          {days.map(({ i, d, due }) => (
            <div
              key={i}
              className={`bc-day${i === todayIdx ? " today" : ""}${i < todayIdx ? " past" : ""}${due.length ? " has" : ""}`}
              onMouseEnter={() => setHoverDay(i)}
              title={due.map((b) => b.name).join(", ")}
            >
              <span className="bc-num num">{d.getUTCDate()}</span>
              <span className="bc-dots">
                {due.slice(0, 3).map((b) => (
                  <i key={b.id} style={{ background: b.kind === "INCOME" ? "var(--good)" : (cats.find((c) => c.id === b.categoryId)?.color ?? "var(--accent)") }} />
                ))}
              </span>
            </div>
          ))}
        </div>
        <p className="faint bc-hover" aria-live="polite">
          {hoverDay !== null && days[hoverDay].due.length
            ? days[hoverDay].due.map((b) => `${b.name} ${formatMoney(b.original, b.currency, locale)}`).join(" · ")
            : " "}
        </p>
      </section>

      {found.length > 0 && (
        <section className="card card-pad found" data-reveal>
          <div className="card-head">
            <h2 className="card-title">
              <Repeat aria-hidden /> {t("bills.found.title")}
            </h2>
          </div>
          <div className="found-list">
            {found.map((f) => {
              const c = cats.find((x) => x.id === f.categoryId)!;
              return (
                <div key={f.key} className="found-item">
                  <CatIcon icon={c.icon} color={c.color} size={34} />
                  <span className="bill-text">
                    <b>{f.note}</b>
                    <small className="faint">{t("bills.found.body", { n: f.months })}</small>
                  </span>
                  <span className="num">{money(f.amount)}</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={async () => {
                      const r = await saveBill({ kind: "EXPENSE", name: f.note, amount: f.amount, currency: currency as "MYR", categoryId: f.categoryId, dayOfMonth: f.dayOfMonth });
                      toast(r.ok ? { text: `${f.note} ✓` } : { text: t("common.error"), tone: "bad" });
                    }}
                  >
                    <Plus aria-hidden /> {t("bills.found.add")}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid-1-1">
        {section("EXPENSE")}
        {section("INCOME")}
      </div>
      {bills.length === 0 && <p className="faint">{t("bills.empty")}</p>}

      {draft && <BillDialog draft={draft} onClose={() => setDraft(null)} />}
    </div>
  );
}

function BillDialog({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const { t, speak } = useI18n();
  const { cats, toast } = useApp();
  const [d, setD] = useState(draft);
  const [busy, setBusy] = useState(false);
  const ofKind = cats.filter((c) => c.kind === d.kind);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t("bills.add")}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const r = await saveBill({ ...d, amount: Number(d.amount), currency: d.currency as "MYR" });
          setBusy(false);
          if (!r.ok) return toast({ text: t("common.error"), tone: "bad" });
          onClose();
        }}
      >
        <div className="dialog-head">
          <h2>{d.id ? d.name : t("bills.add")}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t("common.close")}>
            <X />
          </button>
        </div>
        <div className="dialog-body">
          <div className="seg">
            {(["EXPENSE", "INCOME"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={d.kind === k}
                onClick={() => setD({ ...d, kind: k, categoryId: cats.find((c) => c.kind === k && c.key === (k === "EXPENSE" ? "subscriptions" : "salary"))?.id ?? d.categoryId })}
              >
                {t(`kind.${k}`)}
              </button>
            ))}
          </div>
          <label className="field">
            <span>{t("common.name")}</span>
            <input className="input" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} required maxLength={80} autoFocus placeholder="Netflix, Rent, Salary…" />
          </label>
          <div className="form-row">
            <label className="field">
              <span>{t("common.amount")}</span>
              <input className="input num" type="number" step="0.01" min="0.01" value={d.amount} onChange={(e) => setD({ ...d, amount: e.target.value === "" ? "" : Number(e.target.value) })} required />
            </label>
            <label className="field">
              <span>{t("common.currency")}</span>
              <select className="select" value={d.currency} onChange={(e) => setD({ ...d, currency: e.target.value })}>
                {CURRENCIES.map((c) => (
                  <option key={c.code}>{c.code}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="form-row">
            <label className="field">
              <span>{t("common.category")}</span>
              <select className="select" value={ofKind.some((c) => c.id === d.categoryId) ? d.categoryId : ofKind[0]?.id} onChange={(e) => setD({ ...d, categoryId: e.target.value })}>
                {ofKind.map((c) => (
                  <option key={c.id} value={c.id}>
                    {speak.cat(c)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("bills.day")}</span>
              <input className="input num" type="number" min={1} max={31} value={d.dayOfMonth} onChange={(e) => setD({ ...d, dayOfMonth: Number(e.target.value) })} required />
            </label>
          </div>
        </div>
        <div className="dialog-foot spread">
          {d.id ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={async () => {
                await deleteBill(d.id!);
                onClose();
              }}
            >
              <Trash2 aria-hidden /> {t("common.delete")}
            </button>
          ) : (
            <span />
          )}
          <span className="page-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button className="btn btn-primary" disabled={busy}>
              {busy && <span className="spinner" />}
              {t("common.save")}
            </button>
          </span>
        </div>
      </form>
    </div>
  );
}

