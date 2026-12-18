"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Plus, ScanLine, Search, Trash2, X } from "lucide-react";
import { useApp } from "./AppShell";
import { useI18n } from "./I18nProvider";
import { CatIcon } from "./Icon";
import { TxLine } from "./bits";
import { deleteTransaction, restoreTransaction, updateTransaction } from "@/app/actions";
import { formatDay, formatMonth, fromYmd, inPeriod, periodFor, shiftPeriod, ymd } from "@/lib/dates";
import { CURRENCIES, formatMoney, sum } from "@/lib/money";
import type { SerialTx } from "@/lib/data";
import type { KindName } from "@/lib/categories";

export function TransactionsView({
  txs,
  monthStart,
  periodStart,
  initialCat,
  initialQ,
}: {
  txs: SerialTx[];
  monthStart: number;
  periodStart: string;
  initialCat: string | null;
  initialQ: string;
}) {
  const { t, speak, locale, currency } = useI18n();
  const { cats, openAdd, today } = useApp();
  const [offset, setOffset] = useState(0);
  const [q, setQ] = useState(initialQ);
  const [kind, setKind] = useState<KindName | null>(null);
  const [cat, setCat] = useState<string | null>(initialCat);
  const [editing, setEditing] = useState<SerialTx | null>(null);

  const period = useMemo(() => shiftPeriod(periodFor(fromYmd(periodStart), monthStart), offset, monthStart), [periodStart, monthStart, offset]);
  const searching = q.trim().length > 1;
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return txs.filter((x) => {
      if (!searching && !inPeriod(fromYmd(x.date), period)) return false;
      if (kind && x.kind !== kind) return false;
      if (cat && x.categoryId !== cat) return false;
      if (searching) {
        const c = cats.find((y) => y.id === x.categoryId);
        return x.note.toLowerCase().includes(needle) || (c && speak.cat(c).toLowerCase().includes(needle));
      }
      return true;
    });
  }, [txs, q, searching, kind, cat, period, cats, speak]);

  const groups = useMemo(() => {
    const m = new Map<string, SerialTx[]>();
    for (const x of list) m.set(x.date, [...(m.get(x.date) ?? []), x]);
    return [...m.entries()];
  }, [list]);

  const inc = sum(list.filter((x) => x.kind === "INCOME").map((x) => x.amount));
  const out = sum(list.filter((x) => x.kind === "EXPENSE").map((x) => x.amount));
  const usedCats = useMemo(() => {
    const ids = new Set(txs.filter((x) => searching || inPeriod(fromYmd(x.date), period)).map((x) => x.categoryId));
    return cats.filter((c) => ids.has(c.id));
  }, [txs, cats, period, searching]);

  const dayLabel = (d: string) => {
    if (d === today) return t("common.today");
    if (ymd(new Date(fromYmd(today).getTime() - 864e5)) === d) return t("common.yesterday");
    return formatDay(fromYmd(d), locale, { weekday: "long", day: "numeric", month: "long" });
  };

  return (
    <div className="page">
      <header className="page-head rise">
        <div>
          <h1>{t("tx.title")}</h1>
          <p>{t("tx.count", { n: list.length })}</p>
        </div>
        <div className="page-actions">
          <Link className="btn btn-ghost" href="/import">
            <ScanLine aria-hidden /> {t("nav.import")}
          </Link>
          <a className="btn btn-ghost" href="/api/export">
            <Download aria-hidden /> {t("tx.export")}
          </a>
          <button type="button" className="btn btn-primary" onClick={() => openAdd("")}>
            <Plus aria-hidden /> {t("quick.title")}
          </button>
        </div>
      </header>

      <section className="card tx-bar rise" style={{ animationDelay: "60ms" }}>
        <div className="month-nav" aria-live="polite">
          <button type="button" className="icon-btn" onClick={() => setOffset((o) => o - 1)} aria-label={t("common.prev")} disabled={searching}>
            <ChevronLeft />
          </button>
          <b>{searching ? "—" : formatMonth(period.label, locale)}</b>
          <button type="button" className="icon-btn" onClick={() => setOffset((o) => Math.min(0, o + 1))} aria-label={t("common.next")} disabled={offset === 0 || searching}>
            <ChevronRight />
          </button>
        </div>
        <label className="search">
          <Search size={16} aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("tx.search")} aria-label={t("tx.search")} />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label={t("common.close")}>
              <X size={14} />
            </button>
          )}
        </label>
        <div className="seg">
          {[null, "EXPENSE", "INCOME"].map((k) => (
            <button key={k ?? "all"} type="button" aria-pressed={kind === k} onClick={() => setKind(k as KindName | null)}>
              {k ? t(`kind.${k as KindName}`) : t("tx.all")}
            </button>
          ))}
        </div>
        <div className="tx-sums">
          <span>
            <small className="faint">{t("common.income")}</small>
            <b className="num good">+{formatMoney(inc, currency, locale)}</b>
          </span>
          <span>
            <small className="faint">{t("common.spent")}</small>
            <b className="num">−{formatMoney(out, currency, locale)}</b>
          </span>
          <span>
            <small className="faint">{t("tx.net")}</small>
            <b className={`num ${inc - out >= 0 ? "good" : "bad"}`}>{formatMoney(inc - out, currency, locale, { sign: true })}</b>
          </span>
        </div>
      </section>

      <div className="cat-filter rise" style={{ animationDelay: "100ms" }}>
        <button type="button" className="chip" aria-pressed={cat === null} onClick={() => setCat(null)}>
          {t("tx.all")}
        </button>
        {usedCats.map((c) => (
          <button key={c.id} type="button" className="chip" aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>
            <span className="dot" style={{ background: c.color }} />
            {speak.cat(c)}
          </button>
        ))}
      </div>

      <section className="card card-pad tx-days">
        {groups.length === 0 && <p className="faint tx-empty">{t("tx.empty")}</p>}
        {groups.map(([d, items], gi) => {
          const net = sum(items.map((x) => (x.kind === "INCOME" ? x.amount : -x.amount)));
          return (
            <div key={d} className="tx-day" style={{ animationDelay: `${Math.min(gi, 10) * 40}ms` }}>
              <div className="tx-day-head">
                <b>{dayLabel(d)}</b>
                <span className={`num ${net >= 0 ? "good" : "faint"}`}>{formatMoney(net, currency, locale, { sign: true })}</span>
              </div>
              {items.map((x) => (
                <TxLine key={x.id} tx={x} onClick={() => setEditing(x)} />
              ))}
            </div>
          );
        })}
      </section>

      {editing && <EditTx tx={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EditTx({ tx, onClose }: { tx: SerialTx; onClose: () => void }) {
  const { t, speak } = useI18n();
  const { cats, toast } = useApp();
  const [kind, setKind] = useState<KindName>(tx.kind);
  const [busy, setBusy] = useState(false);
  const ofKind = cats.filter((c) => c.kind === kind);
  const cat = cats.find((c) => c.id === tx.categoryId);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await updateTransaction(tx.id, {
      kind,
      amount: Number(f.get("amount")),
      currency: String(f.get("currency")) as "MYR",
      categoryId: String(f.get("categoryId")),
      note: String(f.get("note") ?? ""),
      date: String(f.get("date")),
    });
    setBusy(false);
    if (!r.ok) return toast({ text: t("common.error"), tone: "bad" });
    toast({ text: t("tx.updated") });
    onClose();
  }

  async function onDelete() {
    setBusy(true);
    const r = await deleteTransaction(tx.id);
    setBusy(false);
    if (!r.ok) return toast({ text: t("common.error"), tone: "bad" });
    onClose();
    toast({
      text: t("tx.deleted"),
      sub: tx.note,
      undo: async () => {
        await restoreTransaction(r.snapshot);
      },
    });
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <form className="dialog" role="dialog" aria-modal="true" aria-label={t("tx.edit")} onSubmit={onSubmit}>
        <div className="dialog-head">
          <h2>{t("tx.edit")}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t("common.close")}>
            <X />
          </button>
        </div>
        <div className="dialog-body">
          <div className="edit-hero">
            {cat && <CatIcon icon={cat.icon} color={cat.color} size={44} />}
            <div className="seg">
              {(["EXPENSE", "INCOME"] as const).map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                  {t(`kind.${k}`)}
                </button>
              ))}
            </div>
            {tx.recurringId && <span className="badge accent">{t("tx.fromBill")}</span>}
          </div>
          <label className="field">
            <span>{t("common.note")}</span>
            <input className="input" name="note" defaultValue={tx.note} maxLength={120} autoFocus />
          </label>
          <div className="form-row">
            <label className="field">
              <span>{t("common.amount")}</span>
              <input className="input num" name="amount" type="number" step="0.01" min="0.01" defaultValue={tx.original} required />
            </label>
            <label className="field">
              <span>{t("common.currency")}</span>
              <select className="select" name="currency" defaultValue={tx.currency}>
                {CURRENCIES.map((c) => (
                  <option key={c.code}>{c.code}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="form-row">
            <label className="field">
              <span>{t("common.category")}</span>
              <select className="select" name="categoryId" key={kind} defaultValue={ofKind.some((c) => c.id === tx.categoryId) ? tx.categoryId : ofKind[0]?.id}>
                {ofKind.map((c) => (
                  <option key={c.id} value={c.id}>
                    {speak.cat(c)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("common.date")}</span>
              <input className="input" name="date" type="date" defaultValue={tx.date} required />
            </label>
          </div>
        </div>
        <div className="dialog-foot spread">
          <button type="button" className="btn btn-danger" onClick={onDelete} disabled={busy}>
            <Trash2 aria-hidden /> {t("common.delete")}
          </button>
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
