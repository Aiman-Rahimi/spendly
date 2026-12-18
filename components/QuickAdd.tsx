"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CalendarDays, Camera, CornerDownLeft, Plus, Repeat, X } from "lucide-react";
import Link from "next/link";
import { useApp } from "./AppShell";
import { useI18n } from "./I18nProvider";
import { CatIcon } from "./Icon";
import { Highlight } from "./Highlight";
import { parseQuickAdd } from "@/lib/parse";
import { fromYmd, ymd } from "@/lib/dates";
import { CURRENCIES, formatMoney } from "@/lib/money";
import { convert } from "@/lib/fx";
import { addTransaction, deleteTransaction } from "@/app/actions";
import type { KindName } from "@/lib/categories";

const EXAMPLES = ["nasi lemak 8.50", "grab rm23 semalam", "gaji 4500", "¥1200 ramen", "netflix 54.90 monthly", "starbucks latte 18.90 last friday"];

type Over = Partial<{ kind: KindName; categoryId: string; date: string; currency: string; recurring: boolean }>;

export function QuickAdd({ modal, initial = "", onClose }: { modal?: boolean; initial?: string; onClose?: () => void }) {
  const { cats, rules, today, rates, toast } = useApp();
  const { t, speak, currency, locale } = useI18n();
  const [text, setText] = useState(initial);
  const [over, setOver] = useState<Over>({});
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const id = useId();

  const parsed = useMemo(
    () => parseQuickAdd(text, { today: fromYmd(today), currency, categories: cats, rules }),
    [text, today, currency, cats, rules],
  );

  const kind = over.kind ?? parsed.kind;
  const ofKind = cats.filter((c) => c.kind === kind);
  const fallback = ofKind.find((c) => c.key === (kind === "EXPENSE" ? "other" : "other_income"))?.id ?? ofKind[0]?.id;
  const overCat = over.categoryId && ofKind.some((c) => c.id === over.categoryId) ? over.categoryId : null;
  const categoryId = overCat ?? (parsed.kind === kind && parsed.categoryId ? parsed.categoryId : fallback);
  const cat = cats.find((c) => c.id === categoryId);
  const cur = over.currency ?? parsed.currency;
  const date = over.date ?? ymd(parsed.date);
  const recurring = over.recurring ?? parsed.recurring;
  const amount = parsed.amount;
  const base = amount !== null && cur !== currency ? convert(amount, cur, currency, rates) : null;

  useEffect(() => {
    input.current?.focus();
    if (initial) input.current?.setSelectionRange(initial.length, initial.length);
  }, [initial]);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal, onClose]);

  const sync = () => {
    if (mirror.current && input.current) mirror.current.scrollLeft = input.current.scrollLeft;
  };

  async function save() {
    if (busy) return;
    if (amount === null || !categoryId) {
      setShake(true);
      window.setTimeout(() => setShake(false), 450);
      return;
    }
    setBusy(true);
    const note = parsed.note || (cat ? speak.cat(cat) : "");
    const res = await addTransaction({
      kind,
      amount,
      currency: cur as (typeof CURRENCIES)[number]["code"],
      categoryId,
      note,
      date,
      recurring,
      guessCategoryId: parsed.categoryId,
    });
    setBusy(false);
    if (!res.ok) {
      toast({ text: t("common.error"), tone: "bad" });
      return;
    }
    toast({
      text: t("quick.saved", { amt: formatMoney(amount, cur, locale), cat: cat ? speak.cat(cat) : "" }),
      sub: res.learned ? t("quick.learned") : undefined,
      undo: async () => {
        await deleteTransaction(res.id);
      },
    });
    setText("");
    setOver({});
    if (modal) onClose?.();
    else input.current?.focus();
  }

  const body = (
    <div className={`qa${modal ? " qa-modal" : ""}${shake ? " shake" : ""}`}>
      <form
        className="qa-row"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Plus className="qa-spark" size={18} aria-hidden />
        <div className="qa-field">
          <div className="qa-mirror" ref={mirror} aria-hidden>
            <Highlight text={text} spans={parsed.spans} />
          </div>
          <input
            ref={input}
            id={id}
            className="qa-input"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (!e.target.value) setOver({});
              requestAnimationFrame(sync);
            }}
            onScroll={sync}
            onKeyUp={sync}
            onSelect={sync}
            placeholder={t("quick.placeholder")}
            aria-label={t("quick.title")}
            autoComplete="off"
            spellCheck={false}
            maxLength={200}
          />
        </div>
        <Link href="/import?tab=receipt" className="icon-btn qa-scan" aria-label={t("quick.scan")} title={t("quick.scan")} onClick={() => modal && onClose?.()}>
          <Camera />
        </Link>
        <button type="submit" className="btn btn-primary qa-save" disabled={busy || !text.trim()}>
          {busy ? <span className="spinner" /> : <CornerDownLeft aria-hidden />}
          <span>{t("quick.save")}</span>
        </button>
      </form>

      {text.trim() ? (
        <div className="qa-preview" aria-live="polite">
          <div className="seg" role="group" aria-label={t("bills.kind")}>
            {(["EXPENSE", "INCOME"] as const).map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setOver((o) => ({ ...o, kind: k, categoryId: undefined }))}>
                {k === "EXPENSE" ? <ArrowUpRight size={14} aria-hidden /> : <ArrowDownLeft size={14} aria-hidden />}
                {t(`kind.${k}`)}
              </button>
            ))}
          </div>

          <div className={`qa-amt${amount === null ? " missing" : ""}`}>
            <span className={`num ${kind === "INCOME" ? "good" : ""}`} key={`${amount}-${cur}`}>
              {amount === null ? "—" : formatMoney(amount, cur, locale)}
            </span>
            <select
              className="qa-cur"
              value={cur}
              onChange={(e) => setOver((o) => ({ ...o, currency: e.target.value }))}
              aria-label={t("common.currency")}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
            {base !== null && <small className="faint num">{t("quick.converted", { amt: formatMoney(base, currency, locale) })}</small>}
          </div>

          <label className="qa-chip qa-cat">
            {cat && <CatIcon icon={cat.icon} color={cat.color} size={24} />}
            <select value={categoryId} onChange={(e) => setOver((o) => ({ ...o, categoryId: e.target.value }))} aria-label={t("common.category")}>
              {ofKind.map((c) => (
                <option key={c.id} value={c.id}>
                  {speak.cat(c)}
                </option>
              ))}
            </select>
          </label>

          <label className="qa-chip">
            <CalendarDays size={15} aria-hidden />
            <input type="date" value={date} max={ymd(new Date(fromYmd(today).getTime() + 366 * 864e5))} onChange={(e) => e.target.value && setOver((o) => ({ ...o, date: e.target.value }))} aria-label={t("common.date")} />
          </label>

          <button type="button" className="qa-chip" aria-pressed={recurring} onClick={() => setOver((o) => ({ ...o, recurring: !recurring }))}>
            <Repeat size={14} aria-hidden /> {t("common.monthly")}
          </button>

          <span className="qa-why faint">
            {amount === null ? <span className="warn">{t("quick.noAmount")}</span> : parsed.matchedBy && !overCat ? t("quick.matched", { word: parsed.matchedBy }) : ""}
          </span>
        </div>
      ) : (
        <div className="qa-examples">
          <span className="faint">{t("quick.examples")}</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              className="chip"
              onClick={() => {
                setText(ex);
                input.current?.focus();
              }}
            >
              {ex}
            </button>
          ))}
        </div>
      )}
      {modal && <p className="qa-hint faint">{t("quick.hint")}</p>}
    </div>
  );

  if (!modal) return body;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="dialog dialog-qa" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <div className="dialog-head">
          <h2 id={`${id}-title`}>{t("quick.title")}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t("common.close")}>
            <X />
          </button>
        </div>
        {body}
      </div>
    </div>
  );
}
