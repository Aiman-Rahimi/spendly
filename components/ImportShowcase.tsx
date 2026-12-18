"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, FileSpreadsheet, MessageSquareText, Pause, Play } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { CatIcon, Monogram } from "./Icon";
import { Ticker, useReducedMotion } from "./motion";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import { today as todayOf } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { ImportCtx } from "@/lib/importing/common";
import { parseReceipt } from "@/lib/importing/receipt";
import { parseNotifications } from "@/lib/importing/notify";
import { csvToDrafts, guessMapping, parseCsv } from "@/lib/importing/csv";
import type { Key } from "@/lib/i18n";

// The showcase runs the real readers on sample input, so what it shows is what the app does.
const CATS = DEFAULT_CATEGORIES.map((c) => ({ id: c.key, key: c.key, name: c.key, kind: c.kind }));
const meta = (id: string) => DEFAULT_CATEGORIES.find((c) => c.key === id) ?? DEFAULT_CATEGORIES.find((c) => c.key === "other")!;

const RECEIPT_ITEMS: [string, string][] = [
  ["GARDENIA ORIGINAL 400G", "4.20"],
  ["SUSU SEGAR 1L", "7.90"],
  ["TELUR GRED A 30 BIJI", "15.60"],
  ["BERAS 5KG", "23.50"],
  ["PANADOL ACTIFAST", "12.90"],
  ["SABUN BASUH 2KG", "18.90"],
];
const RECEIPT_TOTAL = "83.00";

const MESSAGES = [
  { from: "e-wallet", text: "You have paid RM12.90 to ZUS COFFEE KLCC." },
  { from: "Bank", text: "Your card ending 4521 was charged RM86.40 at JAYA GROCER." },
  { from: "Bank", text: "RM6,800.00 has been credited to your account from SYARIKAT MAJU (salary)." },
];

const CSV_ROWS: [string, string, string, string][] = [
  ["Date", "Description", "Debit", "Credit"],
  ["12/12", "GRAB* A-7XK2 KUALA LUMPUR", "18.00", ""],
  ["13/12", "UNIFI BILL PAYMENT", "129.00", ""],
  ["14/12", "LOTUS'S MUTIARA DAMANSARA", "142.35", ""],
  ["15/12", "TEALIVE SS2", "11.90", ""],
  ["16/12", "SHOPEE REFUND", "", "45.00"],
];

type Scene = "receipt" | "paste" | "csv";
const SCENES: { id: Scene; icon: typeof Camera; label: Key; steps: number; every: number }[] = [
  { id: "receipt", icon: Camera, label: "imp.tab.receipt", steps: RECEIPT_ITEMS.length + 1, every: 750 },
  { id: "paste", icon: MessageSquareText, label: "imp.tab.paste", steps: MESSAGES.length * 2, every: 1000 },
  { id: "csv", icon: FileSpreadsheet, label: "imp.tab.csv", steps: CSV_ROWS.length, every: 800 },
];
const HOLD = 3200;

export function ImportShowcase() {
  const { t, locale } = useI18n();
  const reduced = useReducedMotion();
  const [scene, setScene] = useState(0);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const money = (n: number, o?: { sign?: boolean }) => formatMoney(n, "MYR", locale, o);

  const ctx: ImportCtx = useMemo(() => ({ today: todayOf(), currency: "MYR", categories: CATS, rules: [] }), []);
  const receipt = useMemo(
    () =>
      parseReceipt(
        ["KEDAI RUNCIT MESRA", "TAX INVOICE", ...RECEIPT_ITEMS.map(([n, p]) => `${n}   ${p}`), `TOTAL   ${RECEIPT_TOTAL}`, "CASH   100.00"].join("\n"),
        ctx,
      ),
    [ctx],
  );
  const notes = useMemo(() => parseNotifications(MESSAGES.map((m) => m.text).join("\n\n"), ctx), [ctx]);
  const statement = useMemo(() => {
    const year = ctx.today.getUTCFullYear();
    const rows = parseCsv(CSV_ROWS.map((r, i) => (i === 0 ? r : [`${r[0]}/${year}`, `"${r[1]}"`, r[2], r[3]]).join(",")).join("\n"));
    return csvToDrafts(rows, guessMapping(rows), ctx);
  }, [ctx]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const cur = SCENES[scene];
  useEffect(() => {
    if (reduced) {
      setStep(cur.steps);
      return;
    }
    if (paused || !visible) return;
    const done = step >= cur.steps;
    const id = window.setTimeout(
      () => {
        if (done) {
          setScene((s) => (s + 1) % SCENES.length);
          setStep(0);
        } else setStep((s) => s + 1);
      },
      done ? HOLD : step === 0 ? 500 : cur.every,
    );
    return () => window.clearTimeout(id);
  }, [step, scene, paused, visible, reduced, cur]);

  const pick = (i: number) => {
    setScene(i);
    setStep(0);
  };
  const progress = Math.min(1, step / cur.steps);

  return (
    <div className="show card" ref={box} data-reveal>
      <div className="show-top">
        <div className="show-tabs" role="tablist" aria-label={t("imp.title")}>
          {SCENES.map((s, i) => {
            const I = s.icon;
            return (
              <button key={s.id} type="button" role="tab" aria-selected={i === scene} className={i === scene ? "on" : ""} onClick={() => pick(i)}>
                <I aria-hidden /> <span>{t(s.label)}</span>
                {i === scene && <i className="show-prog" style={{ transform: `scaleX(${progress})` }} />}
              </button>
            );
          })}
        </div>
        {!reduced && (
          <button type="button" className="icon-btn" onClick={() => setPaused((p) => !p)} aria-label={t(paused ? "common.play" : "common.pause")}>
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
        )}
      </div>

      <div className="show-body" key={cur.id}>
        {cur.id === "receipt" && (
          <>
            <div className="show-src">
              <div className="paper" aria-hidden>
                <p className="paper-c">KEDAI RUNCIT MESRA</p>
                <p className="paper-c faint">TAX INVOICE</p>
                <ul>
                  {RECEIPT_ITEMS.map(([n, p], i) => {
                    const it = receipt.items[i];
                    return (
                      <li key={n} className={i < step ? "read" : i === step ? "scan" : ""}>
                        <span className="paper-dot">{it && i < step && <CatIcon color={meta(it.categoryId).color} />}</span>
                        <span>{n}</span>
                        <span>{p}</span>
                      </li>
                    );
                  })}
                </ul>
                <p className={`paper-total${step >= RECEIPT_ITEMS.length ? " read" : ""}`}>
                  <span>TOTAL</span>
                  <span>{RECEIPT_TOTAL}</span>
                </p>
              </div>
              <p className="show-cap faint">{t("landing.imp.device")}</p>
            </div>
            <div className="show-out">
              <h3>{t("imp.receipt.saveAs")}</h3>
              <ul>
                {groupsOf(receipt.items.slice(0, step)).map((g) => (
                  <li key={g.id} className="show-row">
                    <CatIcon color={meta(g.id).color} />
                    <span>
                      <b>{t(`cat.${g.id}` as Key)}</b>
                      <small className="faint">{g.n === 1 ? t("landing.imp.item.one") : t("landing.imp.items", { n: g.n })}</small>
                    </span>
                    <Ticker value={g.amount} format={(n) => `−${money(n)}`} className="num" duration={500} />
                  </li>
                ))}
              </ul>
              {step >= cur.steps && (
                <p className="show-check">
                  {t("landing.imp.match", { amt: money(Number(RECEIPT_TOTAL)) })}
                </p>
              )}
            </div>
          </>
        )}

        {cur.id === "paste" && (
          <>
            <div className="show-src show-msgs">
              {MESSAGES.map((m, i) => {
                const shown = step >= i * 2 + 1 || reduced;
                const read = step >= i * 2 + 2 || reduced;
                const d = notes[i];
                return (
                  shown && (
                    <div key={i} className="bubble">
                      <small className="faint">{m.from}</small>
                      <p>{read && d ? <Marked text={m.text} marks={[d.note.toUpperCase(), m.text.match(/RM[\d,.]+/)?.[0] ?? ""]} /> : m.text}</p>
                    </div>
                  )
                );
              })}
            </div>
            <div className="show-out">
              <h3>{t("imp.review.title")}</h3>
              <ul>
                {notes.map(
                  (d, i) =>
                    (step >= i * 2 + 2 || reduced) && (
                      <li key={d.id} className="show-row">
                        <Monogram name={d.note} color={meta(d.categoryId).color} size={32} />
                        <span>
                          <b>{d.note}</b>
                          <small className="faint">{t(`cat.${d.categoryId}` as Key)}</small>
                        </span>
                        <b className={`num ${d.kind === "INCOME" ? "good" : ""}`}>{d.kind === "INCOME" ? "+" : "−"}{money(d.amount)}</b>
                      </li>
                    ),
                )}
              </ul>
            </div>
          </>
        )}

        {cur.id === "csv" && (
          <>
            <div className="show-src">
              <table className={`sheet${step >= 1 ? " mapped" : ""}`} aria-hidden>
                <thead>
                  <tr>
                    {CSV_ROWS[0].map((h, i) => (
                      <th key={h}>
                        {h}
                        <em>{t((["imp.csv.date", "imp.csv.note", "imp.csv.debit", "imp.csv.credit"] as Key[])[i])}</em>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CSV_ROWS.slice(1).map((r, i) => (
                    <tr key={r[1]} className={step >= i + 2 ? "moved" : ""}>
                      {r.map((c, k) => (
                        <td key={k}>{c}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="show-cap faint">{t("landing.imp.csv")}</p>
            </div>
            <div className="show-out">
              <h3>{t("imp.review.title")}</h3>
              <ul>
                {statement.slice(0, Math.max(0, step - 1)).map((d) => (
                  <li key={d.id} className="show-row">
                    <CatIcon color={meta(d.categoryId).color} />
                    <span>
                      <b>{d.note}</b>
                      <small className="faint">{t(`cat.${d.categoryId}` as Key)}</small>
                    </span>
                    <b className={`num ${d.kind === "INCOME" ? "good" : ""}`}>{d.kind === "INCOME" ? "+" : "−"}{money(d.amount)}</b>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function groupsOf(items: { categoryId: string; amount: number }[]) {
  const m = new Map<string, { id: string; amount: number; n: number }>();
  for (const it of items) {
    const g = m.get(it.categoryId) ?? { id: it.categoryId, amount: 0, n: 0 };
    g.amount += it.amount;
    g.n++;
    m.set(it.categoryId, g);
  }
  return [...m.values()];
}

/** Underlines the parts of a message the reader picked out. */
function Marked({ text, marks }: { text: string; marks: string[] }) {
  const ranges = marks
    .filter(Boolean)
    .map((m) => {
      const i = text.toUpperCase().indexOf(m.toUpperCase());
      return i >= 0 ? [i, i + m.length] : null;
    })
    .filter((r): r is number[] => r !== null)
    .sort((a, b) => a[0] - b[0]);
  const out: React.ReactNode[] = [];
  let at = 0;
  ranges.forEach(([s, e], k) => {
    if (s < at) return;
    out.push(text.slice(at, s), <mark key={k}>{text.slice(s, e)}</mark>);
    at = e;
  });
  out.push(text.slice(at));
  return <>{out}</>;
}
