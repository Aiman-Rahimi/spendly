"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CalendarDays, Pause, Play, Repeat, Sparkles } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { CatIcon } from "./Icon";
import { Highlight } from "./Highlight";
import { Ticker, useReducedMotion } from "./motion";
import { parseQuickAdd } from "@/lib/parse";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import { addDays, formatDay, today as todayOf } from "@/lib/dates";
import { BUILTIN_RATES, convert } from "@/lib/fx";
import { CURRENCIES, formatMoney } from "@/lib/money";
import type { Key } from "@/lib/i18n";

const SCRIPT = [
  "nasi lemak 8.50",
  "grab rm23 semalam",
  "¥1280 ichiran ramen",
  "gaji 6800",
  "netflix 54.90 monthly",
  "starbucks latte 18.90 last friday",
  "£3.20 tube oyster",
  "tnb bill 132.40",
];

const catMeta = (key: string | null) => DEFAULT_CATEGORIES.find((c) => c.key === key) ?? DEFAULT_CATEGORIES.find((c) => c.key === "other")!;

type Row = { id: number; note: string; amount: number; currency: string; base: number; key: string | null; kind: "EXPENSE" | "INCOME"; date: Date };

const SEED_ROWS: Omit<Row, "id" | "date">[] = [
  { note: "Lotus's groceries", amount: 86.4, currency: "MYR", base: 86.4, key: "groceries", kind: "EXPENSE" },
  { note: "Petrol · Petronas", amount: 70, currency: "MYR", base: 70, key: "transport", kind: "EXPENSE" },
];

/** The hero: a quick-add box that types its own examples until the visitor takes over. */
export function LiveDemo() {
  const { t, speak, locale } = useI18n();
  const reduced = useReducedMotion();
  const [text, setText] = useState("");
  const [auto, setAuto] = useState(true);
  const [paused, setPaused] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [fresh, setFresh] = useState<number | null>(null);
  const seq = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const day = useMemo(() => todayOf(new Date(), new Date().getTimezoneOffset()), []);

  useEffect(() => {
    setRows(SEED_ROWS.map((r, i) => ({ ...r, id: ++seq.current, date: addDays(day, -1 - i) })));
  }, [day]);

  const parsed = useMemo(() => parseQuickAdd(text, { today: day, currency: "MYR" }), [text, day]);
  const meta = catMeta(parsed.categoryKey ?? (parsed.kind === "INCOME" ? "other_income" : "other"));
  const base = parsed.amount !== null ? convert(parsed.amount, parsed.currency, "MYR", BUILTIN_RATES) : null;

  const commit = (src = text) => {
    const p = parseQuickAdd(src, { today: day, currency: "MYR" });
    if (p.amount === null) return false;
    const id = ++seq.current;
    setRows((rs) =>
      [
        {
          id,
          note: p.note || speak.cat({ id: "", key: p.categoryKey, name: "", kind: p.kind, icon: "", color: "" }),
          amount: p.amount!,
          currency: p.currency,
          base: convert(p.amount!, p.currency, "MYR", BUILTIN_RATES),
          key: p.categoryKey,
          kind: p.kind,
          date: p.date,
        },
        ...rs,
      ].slice(0, 4),
    );
    setFresh(id);
    return true;
  };

  // Typing loop: type a line, hold, add it, clear, next line.
  useEffect(() => {
    if (!auto || paused || reduced) return;
    let cancelled = false;
    let i = 0;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      await sleep(700);
      while (!cancelled) {
        const line = SCRIPT[i % SCRIPT.length];
        for (let c = 1; c <= line.length && !cancelled; c++) {
          setText(line.slice(0, c));
          await sleep(45 + Math.random() * 55);
        }
        await sleep(1300);
        if (cancelled) break;
        commit(line);
        setText("");
        await sleep(900);
        i++;
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, paused, reduced]);

  useEffect(() => {
    if (reduced && auto) setText(SCRIPT[1]);
  }, [reduced, auto]);

  const spent = rows.filter((r) => r.kind === "EXPENSE").reduce((a, r) => a + r.base, 0);
  const income = rows.filter((r) => r.kind === "INCOME").reduce((a, r) => a + r.base, 0);

  const takeOver = () => {
    if (auto) {
      setAuto(false);
      setText("");
    }
  };

  return (
    <div className="demo" aria-label={t("landing.try")}>
      <div className="demo-glow" aria-hidden />
      <div className="demo-card">
        <div className="demo-top">
          <span className="demo-dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <span className="faint">{t("landing.try")}</span>
          {auto && !reduced && (
            <button type="button" className="icon-btn demo-pause" onClick={() => setPaused((p) => !p)} aria-label={t(paused ? "common.play" : "common.pause")}>
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          )}
        </div>

        <form
          className="qa-row demo-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (commit()) setText("");
          }}
        >
          <Sparkles className="qa-spark" size={18} aria-hidden />
          <div className="qa-field">
            <div className="qa-mirror" aria-hidden>
              <Highlight text={text} spans={parsed.spans} />
              {auto && !paused && !reduced && <span className="demo-caret" />}
            </div>
            <input
              ref={input}
              className="qa-input"
              value={text}
              onFocus={takeOver}
              onPointerDown={takeOver}
              onChange={(e) => {
                setAuto(false);
                setText(e.target.value);
              }}
              placeholder={t("landing.try.placeholder")}
              aria-label={t("landing.try")}
              autoComplete="off"
              spellCheck={false}
              maxLength={120}
            />
          </div>
        </form>

        <div className="demo-parsed" aria-live="polite">
          {text.trim() ? (
            <>
              <span className={`pchip pchip-amt${parsed.amount === null ? " off" : ""}`}>
                <small>{t("landing.parsed.amount")}</small>
                <b className="num">{parsed.amount === null ? "—" : formatMoney(parsed.amount, parsed.currency, locale)}</b>
                {base !== null && parsed.currency !== "MYR" && <em className="num">≈ {formatMoney(base, "MYR", locale)}</em>}
              </span>
              <span className="pchip" key={meta.key}>
                <CatIcon icon={meta.icon} color={meta.color} size={22} />
                <span>
                  <small>{t("landing.parsed.category")}</small>
                  <b>{t(`cat.${meta.key}` as Key)}</b>
                </span>
              </span>
              <span className="pchip">
                <CalendarDays size={15} aria-hidden />
                <span>
                  <small>{t("landing.parsed.date")}</small>
                  <b>{formatDay(parsed.date, locale, { weekday: "short", day: "numeric", month: "short" })}</b>
                </span>
              </span>
              {parsed.recurring && (
                <span className="pchip pchip-rec">
                  <Repeat size={14} aria-hidden /> {t("landing.parsed.repeat")}
                </span>
              )}
              {parsed.kind === "INCOME" && (
                <span className="pchip pchip-in">
                  <ArrowDownLeft size={14} aria-hidden /> {t("landing.parsed.income")}
                </span>
              )}
            </>
          ) : (
            <span className="faint demo-empty">{auto ? " " : t("landing.try.empty")}</span>
          )}
        </div>

        <div className="demo-sum">
          <div>
            <small className="faint">{t("landing.preview.month")}</small>
            <Ticker value={spent} format={(n) => formatMoney(-n, "MYR", locale)} className="num demo-spent" />
          </div>
          <div>
            <small className="faint">{t("common.income")}</small>
            <Ticker value={income} format={(n) => formatMoney(n, "MYR", locale, { sign: true })} className="num good demo-in" />
          </div>
        </div>

        <ul className="demo-list">
          {rows.map((r) => {
            const m = catMeta(r.key ?? (r.kind === "INCOME" ? "other_income" : "other"));
            return (
              <li key={r.id} className={r.id === fresh ? "drop" : ""}>
                <CatIcon icon={m.icon} color={m.color} size={32} />
                <span className="txl-main">
                  <b>{r.note}</b>
                  <small>
                    {t(`cat.${m.key}` as Key)} · {formatDay(r.date, locale)}
                  </small>
                </span>
                <span className="txl-amt">
                  <b className={`num ${r.kind === "INCOME" ? "good" : ""}`}>
                    {r.kind === "INCOME" ? "+" : "−"}
                    {formatMoney(r.base, "MYR", locale)}
                  </b>
                  {r.currency !== "MYR" && <small className="num faint">{formatMoney(r.amount, r.currency, locale)}</small>}
                </span>
              </li>
            );
          })}
        </ul>
        {!auto && <p className="faint demo-hint">{t("landing.try.hint")}</p>}
      </div>
    </div>
  );
}

/** An endless strip of example lines. The repeat is hidden from screen readers. */
export function Marquee({ items }: { items: string[] }) {
  const { t } = useI18n();
  const [paused, setPaused] = useState(false);
  const set = (
    <>
      {items.map((x) => (
        <span key={x} className="mq-item mono">
          {x}
        </span>
      ))}
    </>
  );
  return (
    <div className={`mq${paused ? " paused" : ""}`}>
      <div className="mq-track">
        <div className="mq-set">{set}</div>
        <div className="mq-set" aria-hidden inert>
          {set}
        </div>
      </div>
      <button type="button" className="mq-btn icon-btn" onClick={() => setPaused((p) => !p)} aria-pressed={paused} aria-label={t(paused ? "common.play" : "common.pause")}>
        {paused ? <Play size={14} /> : <Pause size={14} />}
      </button>
    </div>
  );
}

/** Counts up when it scrolls into view. */
export function Stat({ value, suffix = "", label }: { value: number; suffix?: string; label: string }) {
  const { locale } = useI18n();
  return (
    <div className="stat" data-reveal>
      <Ticker value={value} duration={1400} className="stat-num num" format={(n) => new Intl.NumberFormat(locale === "ms" ? "ms-MY" : "en-MY").format(Math.round(n)) + suffix} />
      <span className="stat-label">{label}</span>
    </div>
  );
}

/** Pay in one currency, see it in several. Uses the built-in reference table. */
export function Converter() {
  const { t, locale } = useI18n();
  const [amount, setAmount] = useState(1280);
  const [from, setFrom] = useState("JPY");
  const targets = ["MYR", "SGD", "USD", "EUR", "GBP", "IDR"].filter((c) => c !== from).slice(0, 5);
  return (
    <div className="conv card" data-reveal>
      <div className="conv-in">
        <small className="faint">{t("landing.convert.from")}</small>
        <div className="conv-row">
          <select className="select conv-cur" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("common.currency")}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} {c.symbol}
              </option>
            ))}
          </select>
          <input
            className="input num conv-amt"
            type="number"
            min={0}
            value={amount}
            onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
            aria-label={t("common.amount")}
          />
        </div>
        <input type="range" min={0} max={from === "JPY" || from === "KRW" || from === "IDR" ? 100000 : 1000} step={from === "JPY" ? 10 : 1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} aria-label={t("common.amount")} />
      </div>
      <div className="conv-out">
        <small className="faint">{t("landing.convert.to")}</small>
        {targets.map((c, i) => (
          <div key={c} className="conv-line" style={{ animationDelay: `${i * 60}ms` }}>
            <span className="conv-code">{c}</span>
            <Ticker value={convert(amount, from, c, BUILTIN_RATES)} duration={500} className="num" format={(n) => formatMoney(n, c, locale)} />
          </div>
        ))}
        <p className="faint conv-note">{t("landing.convert.sample")}</p>
      </div>
    </div>
  );
}

type QA = { q: Key; a: string; bars?: { label: string; v: number; d: string; c: string }[]; stat?: [string, string] };

/** A short conversation that plays on a loop, to show what the assistant answers. */
export function ChatLoop({ script }: { script: QA[] }) {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<"ask" | "think" | "answer">("ask");
  const [paused, setPaused] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (reduced) {
      setPhase("answer");
      return;
    }
    if (paused || !visible) return;
    const next = phase === "ask" ? "think" : phase === "think" ? "answer" : "ask";
    const wait = phase === "ask" ? 900 : phase === "think" ? 900 : 4200;
    const id = window.setTimeout(() => {
      if (phase === "answer") setI((x) => (x + 1) % script.length);
      setPhase(next);
    }, wait);
    return () => window.clearTimeout(id);
  }, [phase, paused, visible, reduced, script.length]);

  const cur = script[i];
  const max = Math.max(...(cur.bars?.map((b) => b.v) ?? [1]));
  return (
    <div className="chatloop card" ref={box} data-reveal>
      <div className="chatloop-top">
        <span className="faint">{t("nav.assistant")}</span>
        {!reduced && (
          <button type="button" className="icon-btn" onClick={() => setPaused((p) => !p)} aria-label={t(paused ? "common.play" : "common.pause")}>
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
        )}
      </div>
      <div className="chatloop-log" aria-live="polite">
        <div className="msg me" key={`q${i}`}>
          <div className="msg-body">
            <p>{t(cur.q)}</p>
          </div>
        </div>
        {phase === "think" && (
          <div className="msg bot">
            <span className="dots" aria-label={t("ask.thinking")}>
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
        {phase === "answer" && (
          <div className="msg bot" key={`a${i}`}>
            <div className="msg-body">
              <p>{cur.a}</p>
              {cur.stat && (
                <div className="msg-stat good">
                  <small>{cur.stat[0]}</small>
                  <b className="num">{cur.stat[1]}</b>
                </div>
              )}
              {cur.bars && (
                <div className="msg-bars">
                  <ul className="minibars">
                    {cur.bars.map((b, k) => (
                      <li key={b.label}>
                        <span className="minibars-label">{b.label}</span>
                        <span className="minibars-track">
                          <span className="minibars-fill" style={{ width: `${(b.v / max) * 100}%`, background: b.c, animationDelay: `${k * 80}ms` }} />
                        </span>
                        <span className="num minibars-val">{b.d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="chatloop-steps" aria-hidden>
        {script.map((_, k) => (
          <i key={k} className={k === i ? "on" : ""} />
        ))}
      </div>
    </div>
  );
}

/** Draws the forecast chart when it scrolls into view. */
export function ForecastArt() {
  const { t } = useI18n();
  // Hand-made sample shape: steady spending, a bill on day 1, a sale on day 12.
  const actual = [8, 14, 17, 21, 26, 29, 34, 36, 41, 44, 47, 58, 61, 63, 68, 70, 74, 77];
  const last = [9, 15, 19, 22, 25, 30, 33, 37, 40, 44, 46, 49, 53, 56, 59, 62, 66, 69, 72, 76, 79, 82, 86, 89, 92, 95, 98, 100, 103, 105, 108];
  const W = 520;
  const H = 220;
  const x = (i: number) => 16 + (i / 30) * (W - 32);
  const y = (v: number) => H - 20 - (v / 125) * (H - 40);
  const line = (vs: number[], from = 0) => vs.map((v, i) => `${i ? "L" : "M"}${x(i + from).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const fc: number[] = [actual[actual.length - 1]];
  for (let i = actual.length; i < 31; i++) fc.push(fc[fc.length - 1] + 2.9 + (i === 24 ? 6 : 0));
  return (
    <div className="fart card" data-reveal>
      <div className="legend">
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
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("landing.f2.title")}>
        <defs>
          <linearGradient id="fartFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((g) => (
          <line key={g} x1={16} x2={W - 16} y1={20 + g * ((H - 40) / 3)} y2={20 + g * ((H - 40) / 3)} stroke="var(--line)" />
        ))}
        <path className="fart-last" d={line(last)} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="4 4" />
        <path className="fart-area" d={`${line(actual)} L${x(actual.length - 1)},${H - 20} L${x(0)},${H - 20}Z`} fill="url(#fartFill)" />
        <path className="fart-line" d={line(actual)} fill="none" stroke="var(--accent)" strokeWidth={2.5} pathLength={1} strokeLinecap="round" />
        <path className="fart-fc" d={line(fc, actual.length - 1)} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeDasharray="6 6" />
        <circle className="fart-dot" cx={x(actual.length - 1)} cy={y(actual[actual.length - 1])} r={5} fill="var(--accent)" stroke="var(--card)" strokeWidth={3} />
        <g className="fart-flag" transform={`translate(${x(30) - 8}, ${y(fc[fc.length - 1]) - 8})`}>
          <circle r={4} cx={8} cy={8} fill="var(--accent)" />
        </g>
      </svg>
    </div>
  );
}

/** A slow vertical loop of example insight cards. */
export function InsightReel({ items }: { items: { icon: string; tone: "good" | "warn" | "info"; title: string; body: string }[] }) {
  const { t } = useI18n();
  const [paused, setPaused] = useState(false);
  const list = (
    <>
      {items.map((x) => (
        <div key={x.title} className={`ins ins-tone-${x.tone}`}>
          <span className={`ins-ic ins-${x.tone}`}>
            {x.tone === "warn" ? <ArrowUpRight size={16} /> : x.tone === "good" ? <ArrowDownLeft size={16} /> : <Sparkles size={16} />}
          </span>
          <span className="ins-text">
            <b>{x.title}</b>
            <small>{x.body}</small>
          </span>
        </div>
      ))}
    </>
  );
  return (
    <div className={`reel${paused ? " paused" : ""}`} data-reveal>
      <div className="reel-track">
        <div className="reel-set">{list}</div>
        <div className="reel-set" aria-hidden inert>
          {list}
        </div>
      </div>
      <button type="button" className="icon-btn reel-btn" onClick={() => setPaused((p) => !p)} aria-pressed={paused} aria-label={t(paused ? "common.play" : "common.pause")}>
        {paused ? <Play size={14} /> : <Pause size={14} />}
      </button>
    </div>
  );
}
