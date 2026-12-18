"use client";
import { useState } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
import { useApp } from "./AppShell";
import { useI18n } from "./I18nProvider";
import { Icon, ICON_CHOICES } from "./Icon";
import { Spark } from "./charts";
import { deleteGoal, depositGoal, saveGoal } from "@/app/actions";
import { formatDay, fromYmd } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type G = {
  id: string;
  name: string;
  target: number;
  saved: number;
  color: string;
  icon: string;
  deadline: string | null;
  eta: string | null;
  monthly: number;
  need: number;
  onTrack: boolean;
  done: boolean;
  trail: number[];
};

const COLORS = ["#2563eb", "#0ca678", "#f08c00", "#c2255c", "#7048e8", "#e03131", "#1098ad"];

export function GoalsView({ goals }: { goals: G[] }) {
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  return (
    <div className="page">
      <header className="page-head rise">
        <div>
          <h1>{t("goals.title")}</h1>
          <p>{t("goals.sub")}</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> {t("goals.add")}
          </button>
        </div>
      </header>
      {goals.length === 0 && (
        <section className="card card-pad empty-hero">
          <p className="muted">{t("goals.empty")}</p>
        </section>
      )}
      <section className="goal-grid">
        {goals.map((g, i) => (
          <GoalCard key={g.id} g={g} i={i} />
        ))}
      </section>
      {adding && <NewGoal onClose={() => setAdding(false)} />}
    </div>
  );
}

function GoalCard({ g, i }: { g: G; i: number }) {
  const { t, locale, currency, speak } = useI18n();
  const { toast } = useApp();
  const [amt, setAmt] = useState("");
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState(0);
  const money = (n: number) => formatMoney(n, currency, locale);
  const pct = Math.min(1, g.saved / g.target);

  async function add(n: number) {
    if (!n) return;
    setBusy(true);
    const r = await depositGoal(g.id, n);
    setBusy(false);
    if (!r.ok) return toast({ text: t("common.error"), tone: "bad" });
    setAmt("");
    setBurst((b) => b + 1);
    toast({ text: t("goals.deposited", { amt: money(n), name: g.name }), undo: async () => void (await depositGoal(g.id, -n)) });
  }

  return (
    <article className="card goal-card" data-reveal style={{ ["--d" as string]: `${i * 80}ms`, ["--g" as string]: g.color }}>
      <div className="goal-jar" aria-hidden>
        <div className="goal-liquid" style={{ height: `${Math.max(4, pct * 100)}%` }}>
          <svg className="wave w1" viewBox="0 0 200 20" preserveAspectRatio="none">
            <path d="M0 10 Q 25 0 50 10 T 100 10 T 150 10 T 200 10 V20 H0Z" />
          </svg>
          <svg className="wave w2" viewBox="0 0 200 20" preserveAspectRatio="none">
            <path d="M0 10 Q 25 20 50 10 T 100 10 T 150 10 T 200 10 V20 H0Z" />
          </svg>
        </div>
        <span className="goal-icon">
          <Icon name={g.icon} size={22} />
        </span>
        <b className="goal-pct num">{speak.pct(pct)}</b>
        {burst > 0 && (
          <span className="coins" key={burst}>
            {Array.from({ length: 6 }, (_, k) => (
              <i key={k} style={{ ["--k" as string]: k }} />
            ))}
          </span>
        )}
      </div>
      <div className="goal-body">
        <div className="goal-head">
          <h2>{g.name}</h2>
          {g.done ? (
            <span className="badge good">
              <Check size={12} /> {t("goals.done")}
            </span>
          ) : g.deadline ? (
            <span className={`badge ${g.onTrack ? "good" : "warn"}`}>{g.onTrack ? t("goals.onTrack") : t("goals.behind")}</span>
          ) : null}
        </div>
        <p className="goal-amt num">
          {money(g.saved)} <span className="faint">/ {money(g.target)}</span>
        </p>
        <div className="bar goal-bar">
          <span className="bar-fill" style={{ width: `${pct * 100}%`, background: g.color }} />
        </div>
        <dl className="goal-facts">
          {g.deadline && (
            <div>
              <dt>{t("goals.deadline")}</dt>
              <dd>{formatDay(fromYmd(g.deadline), locale, { day: "numeric", month: "short", year: "numeric" })}</dd>
            </div>
          )}
          {g.need > 0 && (
            <div>
              <dt>{t("goals.needLabel")}</dt>
              <dd className="num">{money(g.need)}</dd>
            </div>
          )}
          <div>
            <dt>{t("goals.etaLabel")}</dt>
            <dd>{g.eta ? formatDay(fromYmd(g.eta), locale, { month: "short", year: "numeric" }) : "—"}</dd>
          </div>
        </dl>
        <div className="goal-trail">
          <Spark values={g.trail} color={g.color} />
        </div>
        {!g.done && (
          <form
            className="goal-add"
            onSubmit={(e) => {
              e.preventDefault();
              void add(Number(amt));
            }}
          >
            {[50, 100, 500].map((n) => (
              <button key={n} type="button" className="chip" onClick={() => add(n)} disabled={busy}>
                +{formatMoney(n, currency, locale, { compact: true })}
              </button>
            ))}
            <input className="input num" type="number" min="1" step="0.01" placeholder={t("goals.deposit")} value={amt} onChange={(e) => setAmt(e.target.value)} aria-label={t("goals.deposit")} />
            <button className="btn btn-primary btn-sm" disabled={busy || !amt}>
              {busy ? <span className="spinner" /> : <Plus aria-hidden />}
            </button>
          </form>
        )}
        <button type="button" className="btn btn-quiet btn-sm goal-del" onClick={() => deleteGoal(g.id)}>
          <Trash2 aria-hidden /> {t("goals.remove")}
        </button>
      </div>
    </article>
  );
}

function NewGoal({ onClose }: { onClose: () => void }) {
  const { t, currency } = useI18n();
  const { toast } = useApp();
  const [color, setColor] = useState(COLORS[0]);
  const [icon, setIcon] = useState("piggy");
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t("goals.add")}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const r = await saveGoal({ name: String(f.get("name")), target: Number(f.get("target")), deadline: String(f.get("deadline") || "") || null, color, icon });
          if (!r.ok) return toast({ text: t("common.error"), tone: "bad" });
          onClose();
        }}
      >
        <div className="dialog-head">
          <h2>{t("goals.add")}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t("common.close")}>
            <X />
          </button>
        </div>
        <div className="dialog-body">
          <label className="field">
            <span>{t("common.name")}</span>
            <input className="input" name="name" required maxLength={60} autoFocus placeholder="Emergency fund, Umrah, Japan…" />
          </label>
          <div className="form-row">
            <label className="field">
              <span>
                {t("goals.target")} ({currency})
              </span>
              <input className="input num" name="target" type="number" min="1" step="1" required />
            </label>
            <label className="field">
              <span>
                {t("goals.deadline")} <em className="faint">({t("common.optional")})</em>
              </span>
              <input className="input" name="deadline" type="date" />
            </label>
          </div>
          <div className="pickers">
            <div className="swatches" role="radiogroup" aria-label="Colour">
              {COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} style={{ background: c }} onClick={() => setColor(c)} />
              ))}
            </div>
            <div className="icon-pick" role="radiogroup" aria-label="Icon">
              {ICON_CHOICES.slice(0, 12).map((n) => (
                <button key={n} type="button" role="radio" aria-checked={icon === n} aria-label={n} onClick={() => setIcon(n)} style={icon === n ? { color, borderColor: color } : undefined}>
                  <Icon name={n} size={16} />
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button className="btn btn-primary">{t("common.save")}</button>
        </div>
      </form>
    </div>
  );
}
