"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CircleHelp, Repeat } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { CatIcon, Icon } from "./Icon";
import { Ticker } from "./motion";
import { useApp } from "./AppShell";
import { QuickAdd } from "./QuickAdd";
import { formatMoney } from "@/lib/money";
import { formatDay, fromYmd } from "@/lib/dates";
import type { Insight } from "@/lib/insights";
import type { SerialTx } from "@/lib/data";

export function Greeting({ name }: { name: string }) {
  const { t } = useI18n();
  const [h, setH] = useState<number | null>(null);
  useEffect(() => setH(new Date().getHours()), []);
  const key = h === null ? "dash.greeting.morning" : h < 12 ? "dash.greeting.morning" : h < 18 ? "dash.greeting.afternoon" : "dash.greeting.evening";
  const first = name.split(/\s+/)[0];
  return <span style={{ visibility: h === null ? "hidden" : undefined }}>{t(key, { name: first })}</span>;
}

export function MoneyTicker({ value, className, sign }: { value: number; className?: string; sign?: boolean }) {
  const { locale, currency } = useI18n();
  return <Ticker value={value} className={className} format={(n) => formatMoney(n, currency, locale, { sign })} />;
}

export function Help({ text }: { text: string }) {
  return (
    <span className="help" tabIndex={0} aria-label={text}>
      <CircleHelp size={14} aria-hidden />
      <span className="help-pop" role="tooltip">
        {text}
      </span>
    </span>
  );
}

export function InsightCard({ x, i = 0 }: { x: Insight; i?: number }) {
  const inner = (
    <>
      <span className={`ins-ic ins-${x.tone}`}>
        <Icon name={x.icon} size={16} />
      </span>
      <span className="ins-text">
        <b>{x.title}</b>
        <small>{x.body}</small>
      </span>
      {x.href && <ArrowRight className="ins-go" size={15} aria-hidden />}
    </>
  );
  const style = { ["--d" as string]: `${i * 70}ms`, ...(x.color && { ["--tint" as string]: x.color }) };
  return x.href ? (
    <Link href={x.href} className={`ins ins-tone-${x.tone}`} style={style} data-reveal>
      {inner}
    </Link>
  ) : (
    <div className={`ins ins-tone-${x.tone}`} style={style} data-reveal>
      {inner}
    </div>
  );
}

export function TxLine({ tx, onClick, fresh }: { tx: SerialTx; onClick?: () => void; fresh?: boolean }) {
  const { cats } = useApp();
  const { speak, locale, currency } = useI18n();
  const c = cats.find((x) => x.id === tx.categoryId);
  const foreign = tx.currency !== currency;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} className={`txl${fresh ? " fresh" : ""}`} onClick={onClick}>
      {c && <CatIcon icon={c.icon} color={c.color} size={34} />}
      <span className="txl-main">
        <b>{tx.note || (c ? speak.cat(c) : "")}</b>
        <small>
          {c ? speak.cat(c) : ""}
          {tx.recurringId && (
            <>
              {" · "}
              <Repeat size={11} aria-hidden className="inline-ic" />
            </>
          )}
          {" · "}
          {formatDay(fromYmd(tx.date), locale, { day: "numeric", month: "short" })}
        </small>
      </span>
      <span className="txl-amt">
        <b className={`num ${tx.kind === "INCOME" ? "good" : ""}`}>
          {tx.kind === "INCOME" ? "+" : "−"}
          {formatMoney(tx.amount, currency, locale)}
        </b>
        {foreign && <small className="num faint">{formatMoney(tx.original, tx.currency, locale)}</small>}
      </span>
    </Tag>
  );
}

export function InlineQuickAdd() {
  return <QuickAdd />;
}

export function AddButton({ label }: { label: string }) {
  const { openAdd } = useApp();
  return (
    <button type="button" className="btn btn-primary" onClick={() => openAdd("")}>
      {label}
    </button>
  );
}
