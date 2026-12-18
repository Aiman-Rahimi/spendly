"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Camera, FileSpreadsheet, MessageSquareText, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useApp } from "./AppShell";
import { useI18n } from "./I18nProvider";
import { CatIcon } from "./Icon";
import { importTransactions, knownImportKeys } from "@/app/actions";
import { fromYmd, formatDay } from "@/lib/dates";
import { formatMoney, round } from "@/lib/money";
import { draftId, type Draft, type ImportCtx } from "@/lib/importing/common";
import { parseReceipt, receiptToDrafts, type Receipt, type ReceiptItem } from "@/lib/importing/receipt";
import { parseNotifications } from "@/lib/importing/notify";
import { csvToDrafts, guessMapping, parseCsv, type Mapping } from "@/lib/importing/csv";

type Tab = "receipt" | "paste" | "csv";

function useCtx(): ImportCtx {
  const { cats, rules, today } = useApp();
  const { currency } = useI18n();
  return useMemo(() => ({ today: fromYmd(today), currency, categories: cats, rules }), [cats, rules, today, currency]);
}

/** Saves rows and reports back the way the rest of the app does. */
function useSave() {
  const { toast } = useApp();
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const save = async (rows: Draft[]) => {
    if (!rows.length) return false;
    setBusy(true);
    const r = await importTransactions(rows.map(({ kind, amount, currency, categoryId, note, date, key }) => ({ kind, amount, currency: currency as "MYR", categoryId, note, date, key })));
    setBusy(false);
    if (!r.ok) {
      toast({ text: t("common.error"), tone: "bad" });
      return false;
    }
    toast({ text: r.added === 1 ? t("imp.review.saved.one") : t("imp.review.saved", { n: r.added }), sub: r.skipped ? t("imp.review.skipped", { n: r.skipped }) : undefined });
    router.refresh();
    return true;
  };
  return { save, busy };
}

export function ImportView({ initialTab }: { initialTab: Tab }) {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>(initialTab);
  const tabs: { id: Tab; icon: typeof Camera; label: string }[] = [
    { id: "receipt", icon: Camera, label: t("imp.tab.receipt") },
    { id: "paste", icon: MessageSquareText, label: t("imp.tab.paste") },
    { id: "csv", icon: FileSpreadsheet, label: t("imp.tab.csv") },
  ];
  return (
    <div className="page">
      <header className="page-head rise">
        <div>
          <h1>{t("imp.title")}</h1>
          <p>{t("imp.sub")}</p>
        </div>
      </header>
      <div className="imp-tabs rise" role="tablist" style={{ animationDelay: "40ms" }}>
        {tabs.map(({ id, icon: I, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? "on" : ""}
            onClick={() => {
              setTab(id);
              window.history.replaceState(null, "", `/import?tab=${id}`);
            }}
          >
            <I aria-hidden /> {label}
          </button>
        ))}
      </div>
      {tab === "receipt" && <ReceiptPane />}
      {tab === "paste" && <PastePane />}
      {tab === "csv" && <CsvPane />}
    </div>
  );
}

/* ---------------- Receipt ---------------- */

type Stage = { at: "idle" } | { at: "working"; step: "loading" | "reading"; pct: number } | { at: "done"; text: string } | { at: "failed" };

function ReceiptPane() {
  const { t, locale, speak } = useI18n();
  const { cats } = useApp();
  const ctx = useCtx();
  const { save, busy } = useSave();
  const [stage, setStage] = useState<Stage>({ at: "idle" });
  const [preview, setPreview] = useState<string | null>(null);
  const [r, setR] = useState<Receipt | null>(null);
  const [total, setTotal] = useState<string>("");
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const expense = cats.filter((c) => c.kind === "EXPENSE");

  const run = async (source: Blob | HTMLCanvasElement) => {
    setR(null);
    setStage({ at: "working", step: "loading", pct: 0 });
    try {
      const { readReceipt } = await import("@/lib/ocr");
      const text = await readReceipt(source, (step, pct) => setStage({ at: "working", step, pct }));
      const parsed = parseReceipt(text, ctx);
      setR(parsed);
      setTotal(parsed.total !== null ? String(parsed.total) : "");
      setStage({ at: "done", text });
    } catch {
      setStage({ at: "failed" });
    }
  };
  const onFile = (f: File | undefined) => {
    if (!f || !f.type.startsWith("image/")) return;
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(f));
    void run(f);
  };
  const onSample = async () => {
    const { sampleReceipt } = await import("@/lib/ocr");
    const canvas = sampleReceipt(ctx.today);
    setPreview(canvas.toDataURL("image/png"));
    void run(canvas);
  };
  const reset = () => {
    setStage({ at: "idle" });
    setR(null);
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview(null);
  };

  const items = r?.items ?? [];
  const itemsSum = round(items.reduce((a, b) => a + (b.amount || 0), 0));
  const totalNum = Number(total);
  const hasTotal = total.trim() !== "" && Number.isFinite(totalNum) && totalNum > 0;
  const extra = hasTotal ? round(totalNum - itemsSum) : 0;
  const far = hasTotal && Math.abs(extra) > Math.max(1, totalNum * 0.12);
  const drafts = r ? receiptToDrafts({ ...r, items, extra, total: hasTotal ? totalNum : null }, ctx) : [];
  const money = (n: number) => formatMoney(n, r?.currency ?? ctx.currency, locale);

  const setItem = (id: string, patch: Partial<ReceiptItem>) => r && setR({ ...r, items: r.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) });

  if (stage.at === "idle" || stage.at === "failed") {
    return (
      <section className="card card-pad imp-pane rise" style={{ animationDelay: "80ms" }}>
        <label
          className={`drop${drag ? " over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            onFile(e.dataTransfer.files[0]);
          }}
        >
          <input ref={input} type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          <Camera className="drop-ic" aria-hidden />
          <b>{t("imp.receipt.pick")}</b>
          <span className="faint">{t("imp.receipt.drop")}</span>
        </label>
        {stage.at === "failed" && (
          <p className="form-err" role="alert">
            {t("imp.receipt.failed")}
          </p>
        )}
        <div className="imp-foot">
          <p className="faint">
            {t("imp.receipt.hint")} {t("imp.receipt.tips")}
          </p>
          <button type="button" className="btn btn-ghost" onClick={onSample}>
            {t("imp.receipt.sample")}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="imp-receipt rise" style={{ animationDelay: "80ms" }}>
      <figure className="card imp-photo">
        {preview && <img src={preview} alt="" />}
        {stage.at === "working" && (
          <figcaption className="imp-progress" aria-live="polite">
            <span>{stage.step === "loading" ? t("imp.receipt.loading") : t("imp.receipt.reading", { pct: stage.pct })}</span>
            <span className="bar">
              <span style={{ width: `${stage.step === "loading" ? Math.max(6, stage.pct * 0.3) : 30 + stage.pct * 0.7}%` }} />
            </span>
          </figcaption>
        )}
        {stage.at === "working" && <span className="scanline" aria-hidden />}
      </figure>

      <div className="card card-pad imp-result">
        {stage.at === "working" || !r ? (
          <div className="imp-skeleton" aria-hidden>
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} style={{ width: `${88 - ((i * 17) % 40)}%` }} />
            ))}
          </div>
        ) : (
          <>
            <div className="form-row">
              <label className="field">
                <span>{t("imp.receipt.shop")}</span>
                <input className="input" value={r.merchant} maxLength={60} onChange={(e) => setR({ ...r, merchant: e.target.value })} />
              </label>
              <label className="field">
                <span>{t("common.date")}</span>
                <input
                  className="input"
                  type="date"
                  value={r.date.toISOString().slice(0, 10)}
                  onChange={(e) => e.target.value && setR({ ...r, date: fromYmd(e.target.value) })}
                />
              </label>
            </div>

            <h2 className="imp-sub">{t("imp.receipt.items")}</h2>
            {items.length === 0 && <p className="faint">{t("imp.receipt.none")}</p>}
            <ul className="imp-items">
              {items.map((it) => (
                <li key={it.id}>
                  <input className="input" aria-label={t("imp.receipt.itemName")} value={it.name} onChange={(e) => setItem(it.id, { name: e.target.value })} />
                  <span className="imp-cat">
                    <CatIcon color={expense.find((c) => c.id === it.categoryId)?.color ?? "#888"} />
                    <select className="select" aria-label={t("common.category")} value={it.categoryId} onChange={(e) => setItem(it.id, { categoryId: e.target.value })}>
                      {expense.map((c) => (
                        <option key={c.id} value={c.id}>
                          {speak.cat(c)}
                        </option>
                      ))}
                    </select>
                  </span>
                  <input
                    className="input num imp-amt"
                    type="number"
                    step="0.01"
                    min="0"
                    aria-label={t("common.amount")}
                    value={Number.isFinite(it.amount) ? it.amount : ""}
                    onChange={(e) => setItem(it.id, { amount: Number(e.target.value) })}
                  />
                  <button type="button" className="icon-btn" aria-label={t("common.delete")} onClick={() => setR({ ...r, items: r.items.filter((x) => x.id !== it.id) })}>
                    <X />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn btn-quiet imp-add"
              onClick={() => setR({ ...r, items: [...r.items, { id: draftId(), name: "", amount: 0, categoryId: items[items.length - 1]?.categoryId ?? expense[0]?.id }] })}
            >
              <Plus aria-hidden /> {t("imp.receipt.addItem")}
            </button>

            <dl className="imp-sums">
              <div>
                <dt>{t("imp.receipt.itemsSum")}</dt>
                <dd className="num">{money(itemsSum)}</dd>
              </div>
              {hasTotal && Math.abs(extra) >= 0.01 && (
                <div>
                  <dt>{t("imp.receipt.extra")}</dt>
                  <dd className="num">{formatMoney(extra, r.currency, locale, { sign: true })}</dd>
                </div>
              )}
              <div className="imp-total">
                <dt>
                  <label htmlFor="rc-total">{t("imp.receipt.total")}</label>
                </dt>
                <dd>
                  <input id="rc-total" className="input num" type="number" step="0.01" min="0" value={total} onChange={(e) => setTotal(e.target.value)} />
                </dd>
              </div>
            </dl>
            {far && (
              <p className="imp-warn" role="status">
                {t("imp.receipt.doubt")}
              </p>
            )}

            {drafts.length > 0 && (
              <div className="imp-saveas">
                <h2 className="imp-sub">{t("imp.receipt.saveAs")}</h2>
                <ul>
                  {drafts.map((d) => {
                    const c = cats.find((x) => x.id === d.categoryId);
                    return (
                      <li key={d.id}>
                        {c && <CatIcon color={c.color} />}
                        <span>
                          <b>{c ? speak.cat(c) : ""}</b>
                          <small className="faint">{d.note}</small>
                        </span>
                        <b className="num">−{money(d.amount)}</b>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <details className="imp-raw">
              <summary>{t("imp.receipt.raw")}</summary>
              <pre>{stage.at === "done" ? stage.text : ""}</pre>
            </details>

            <div className="imp-actions">
              <button type="button" className="btn btn-ghost" onClick={reset}>
                <RotateCcw aria-hidden /> {t("imp.receipt.again")}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || drafts.length === 0}
                onClick={async () => {
                  if (await save(drafts)) reset();
                }}
              >
                {busy && <span className="spinner" />}
                {drafts.length === 1 ? t("imp.review.save.one") : t("imp.review.save", { n: drafts.length })}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* ---------------- Pasted messages ---------------- */

const SAMPLE_MESSAGES = (d: string, y: string) => `You have paid RM12.90 to ZUS COFFEE KLCC on ${d}.

Your card ending 4521 was charged RM86.40 at JAYA GROCER on ${d}.

RM150.00 has been debited from your account for TNB ELECTRICITY via JomPAY on ${y}.

Pindahan RM50.00 kepada AHMAD BIN ALI berjaya pada ${y}.

RM35.00 has been credited to your account from SHOPEE refund on ${y}.`;

function PastePane() {
  const { t } = useI18n();
  const ctx = useCtx();
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [none, setNone] = useState(false);

  const read = async (src = text) => {
    const list = parseNotifications(src, ctx);
    setNone(list.length === 0);
    setDrafts(list.length ? await markKnown(list) : null);
  };
  const fmt = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

  return (
    <>
      <section className="card card-pad imp-pane rise" style={{ animationDelay: "80ms" }}>
        <label className="field">
          <span>{t("imp.paste.label")}</span>
          <textarea
            className="input imp-text"
            rows={7}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setNone(false);
            }}
            placeholder={SAMPLE_MESSAGES("17/12/2026", "16/12/2026").split("\n\n").slice(0, 2).join("\n\n")}
          />
        </label>
        <div className="imp-foot">
          <p className="faint">{t("imp.paste.hint")}</p>
          <span className="page-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                const y = new Date(ctx.today.getTime() - 86_400_000);
                const s = SAMPLE_MESSAGES(fmt(ctx.today), fmt(y));
                setText(s);
                void read(s);
              }}
            >
              {t("imp.paste.sample")}
            </button>
            <button type="button" className="btn btn-primary" disabled={!text.trim()} onClick={() => void read()}>
              {t("imp.paste.read")} <ArrowRight aria-hidden />
            </button>
          </span>
        </div>
        {none && <p className="form-err">{t("imp.paste.none")}</p>}
      </section>
      {drafts && (
        <Review
          drafts={drafts}
          onChange={setDrafts}
          onSaved={() => {
            setDrafts(null);
            setText("");
          }}
        />
      )}
    </>
  );
}

/* ---------------- Bank statement ---------------- */

const SAMPLE_CSV = (rows: [string, string, string, string][]) =>
  ["Account Statement", "Account,Savings Account-i", "Date,Description,Debit,Credit,Balance", ...rows.map((r) => r.map((c) => (/[,"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")), ""].join("\n");

function sampleStatement(today: Date) {
  const d = (n: number) => {
    const x = new Date(today.getTime() - n * 86_400_000);
    return `${String(x.getUTCDate()).padStart(2, "0")}/${String(x.getUTCMonth() + 1).padStart(2, "0")}/${x.getUTCFullYear()}`;
  };
  return SAMPLE_CSV([
    [d(9), "OPENING BALANCE", "", ""],
    [d(8), "GRAB* A-7XK2 KUALA LUMPUR", "18.00", ""],
    [d(7), "PETRONAS JLN DUTA", "80.00", ""],
    [d(6), "SALARY SYARIKAT MAJU", "", "6800.00"],
    [d(5), "UNIFI BILL PAYMENT", "129.00", ""],
    [d(4), "LOTUS'S MUTIARA DAMANSARA", "142.35", ""],
    [d(3), "TEALIVE SS2", "11.90", ""],
    [d(2), "IBG TRANSFER TO SITI AMINAH", "200.00", ""],
    [d(1), "SHOPEE REFUND", "", "45.00"],
  ]);
}

function CsvPane() {
  const { t } = useI18n();
  const ctx = useCtx();
  const [file, setFile] = useState<{ name: string; rows: string[][] } | null>(null);
  const [map, setMap] = useState<Mapping | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);

  const load = async (name: string, text: string) => {
    const rows = parseCsv(text);
    const m = guessMapping(rows);
    setFile({ name, rows });
    setMap(m);
    await build(rows, m);
  };
  const build = async (rows: string[][], m: Mapping) => {
    const list = csvToDrafts(rows, m, ctx);
    setDrafts(list.length ? await markKnown(list) : []);
  };
  const header = file && map ? (map.header >= 0 ? file.rows[map.header] : file.rows[0].map((_, i) => `#${i + 1}`)) : [];
  const setCol = (k: keyof Mapping, v: number) => {
    if (!file || !map) return;
    const next = { ...map, [k]: v };
    // Debit/credit columns and a single amount column are alternatives.
    if (k === "amount" && v >= 0) Object.assign(next, { debit: -1, credit: -1 });
    if ((k === "debit" || k === "credit") && v >= 0) next.amount = -1;
    setMap(next);
    void build(file.rows, next);
  };

  return (
    <>
      <section className="card card-pad imp-pane rise" style={{ animationDelay: "80ms" }}>
        <label className="drop drop-sm">
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) await load(f.name, await f.text());
              e.target.value = "";
            }}
          />
          <FileSpreadsheet className="drop-ic" aria-hidden />
          <b>{file ? file.name : t("imp.csv.pick")}</b>
          {file && <span className="faint">{t("imp.csv.rows", { n: file.rows.length, file: file.name })}</span>}
        </label>
        <div className="imp-foot">
          <p className="faint">{t("imp.csv.hint")}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void load("sample-statement.csv", sampleStatement(ctx.today))}>
            {t("imp.csv.sample")}
          </button>
        </div>
        {file && map && (
          <fieldset className="imp-map">
            <legend>{t("imp.csv.cols")}</legend>
            {(["date", "note", "amount", "debit", "credit"] as const).map((k) => (
              <label key={k} className="field">
                <span>{t(`imp.csv.${k}`)}</span>
                <select className="select" value={map[k]} onChange={(e) => setCol(k, Number(e.target.value))}>
                  <option value={-1}>{t("imp.csv.unused")}</option>
                  {header.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `#${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
        )}
        {file && drafts && drafts.length === 0 && <p className="form-err">{t("imp.csv.bad")}</p>}
      </section>
      {drafts && drafts.length > 0 && (
        <Review
          drafts={drafts}
          onChange={setDrafts}
          onSaved={() => {
            setDrafts(null);
            setFile(null);
            setMap(null);
          }}
        />
      )}
    </>
  );
}

/** Unticks rows this account already has. */
async function markKnown(list: Draft[]) {
  const keys = list.map((d) => d.key).filter((k): k is string => Boolean(k));
  const known = new Set(keys.length ? await knownImportKeys(keys) : []);
  return list.map((d) => (d.key && known.has(d.key) ? { ...d, include: false, known: true } : d));
}

/* ---------------- Shared review list ---------------- */

function range(dates: string[], locale: string) {
  if (!dates.length) return "";
  const sorted = [...dates].sort();
  const f = (s: string) => formatDay(fromYmd(s), locale, { day: "numeric", month: "short" });
  return sorted[0] === sorted[sorted.length - 1] ? f(sorted[0]) : `${f(sorted[0])} – ${f(sorted[sorted.length - 1])}`;
}

function Review({ drafts, onChange, onSaved }: { drafts: Draft[]; onChange: (d: Draft[]) => void; onSaved: () => void }) {
  const { t, locale, speak, currency } = useI18n();
  const { cats } = useApp();
  const { save, busy } = useSave();
  const chosen = drafts.filter((d) => d.include);
  const outSum = chosen.filter((d) => d.kind === "EXPENSE" && d.currency === currency).reduce((a, d) => a + d.amount, 0);
  const inSum = chosen.filter((d) => d.kind === "INCOME" && d.currency === currency).reduce((a, d) => a + d.amount, 0);
  const all = drafts.length > 0 && chosen.length === drafts.length;
  const set = (id: string, patch: Partial<Draft>) => onChange(drafts.map((d) => (d.id === id ? { ...d, ...patch } : d)));

  return (
    <section className="card imp-review rise" style={{ animationDelay: "60ms" }} aria-label={t("imp.review.title")}>
      <header className="imp-review-head">
        <label className="imp-check">
          <input type="checkbox" checked={all} onChange={() => onChange(drafts.map((d) => ({ ...d, include: !all })))} />
          <span>{t("imp.review.all")}</span>
        </label>
        <span className="faint num">
          {t("imp.review.count", { n: chosen.length, out: formatMoney(outSum, currency, locale), in: formatMoney(inSum, currency, locale) })}
        </span>
      </header>
      <ul className="imp-rows">
        {drafts.map((d) => {
          const ofKind = cats.filter((c) => c.kind === d.kind);
          const cat = cats.find((c) => c.id === d.categoryId);
          return (
            <li key={d.id} className={d.include ? "" : "off"}>
              <input type="checkbox" aria-label={t("imp.review.include")} checked={d.include} onChange={() => set(d.id, { include: !d.include })} />
              <input className="input imp-date" title={d.source} type="date" aria-label={t("common.date")} value={d.date} onChange={(e) => e.target.value && set(d.id, { date: e.target.value })} />
              <span className="imp-note">
                <input className="input" aria-label={t("common.note")} value={d.note} maxLength={120} onChange={(e) => set(d.id, { note: e.target.value })} />
                {d.known && <span className="badge">{t("imp.review.dup")}</span>}
              </span>
              <span className="imp-cat">
                <CatIcon color={cat?.color ?? "#888"} />
                <select className="select" aria-label={t("common.category")} value={d.categoryId} onChange={(e) => set(d.id, { categoryId: e.target.value })}>
                  {ofKind.map((c) => (
                    <option key={c.id} value={c.id}>
                      {speak.cat(c)}
                    </option>
                  ))}
                </select>
              </span>
              <span className="imp-money">
                <button
                  type="button"
                  className={`imp-kind ${d.kind === "INCOME" ? "in" : "out"}`}
                  title={t("imp.review.flip")}
                  aria-label={t("imp.review.flip")}
                  onClick={() => {
                    const kind = d.kind === "INCOME" ? "EXPENSE" : "INCOME";
                    const first = cats.find((c) => c.kind === kind && c.key === (kind === "INCOME" ? "other_income" : "other")) ?? cats.find((c) => c.kind === kind);
                    set(d.id, { kind, categoryId: first?.id ?? d.categoryId });
                  }}
                >
                  {d.kind === "INCOME" ? <Plus /> : <Minus />}
                </button>
                <input
                  className="input num imp-amt"
                  type="number"
                  step="0.01"
                  min="0.01"
                  aria-label={t("common.amount")}
                  value={d.amount}
                  onChange={(e) => set(d.id, { amount: Number(e.target.value) })}
                />
                {d.currency !== currency && <small className="faint">{d.currency}</small>}
              </span>
            </li>
          );
        })}
      </ul>
      <footer className="imp-review-foot">
        <span className="faint">{range(chosen.map((d) => d.date), locale)}</span>
        <span className="page-actions">
          <Link href="/transactions" className="btn btn-quiet">
            {t("nav.transactions")}
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || chosen.length === 0 || chosen.some((d) => !(d.amount > 0))}
            onClick={async () => {
              if (await save(chosen)) onSaved();
            }}
          >
            {busy && <span className="spinner" />}
            {chosen.length === 1 ? t("imp.review.save.one") : t("imp.review.save", { n: chosen.length })}
          </button>
        </span>
      </footer>
    </section>
  );
}
