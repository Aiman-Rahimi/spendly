"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { Download, Globe, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useApp } from "./AppShell";
import { useI18n } from "./I18nProvider";
import { CatIcon, ICON_CHOICES, Icon } from "./Icon";
import { addCategory, deleteAccount, deleteRule, resetDemo, saveSettings, setPrefs } from "@/app/actions";
import { CURRENCIES } from "@/lib/money";
import type { KindName } from "@/lib/categories";

const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647", "#868e96"];

export function SettingsView({
  user,
  rules,
  rates,
  theme,
  locale,
}: {
  user: { name: string; currency: string; monthStart: number; demo: boolean };
  rules: { id: string; keyword: string; categoryId: string; hits: number }[];
  rates: { source: string; date: string | null };
  theme: string;
  locale: string;
}) {
  const { t, speak } = useI18n();
  const { cats, toast } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [th, setTh] = useState(theme);
  const [newCat, setNewCat] = useState<{ name: string; kind: KindName; color: string; icon: string } | null>(null);
  const [confirm, setConfirm] = useState("");

  return (
    <div className="page settings">
      <header className="page-head rise">
        <div>
          <h1>{t("set.title")}</h1>
        </div>
      </header>

      {user.demo && (
        <section className="card card-pad demo-note rise">
          <p>{t("set.demo")}</p>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await resetDemo();
              setBusy(false);
              toast({ text: t("set.saved") });
            }}
          >
            {busy ? <span className="spinner" /> : <RotateCcw aria-hidden />} {t("set.demo.reset")}
          </button>
        </section>
      )}

      <section className="card card-pad set-block" data-reveal>
        <h2>{t("set.profile")}</h2>
        <form
          className="set-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            const r = await saveSettings({ name: String(f.get("name")), currency: String(f.get("currency")), monthStart: Number(f.get("monthStart")) });
            setBusy(false);
            toast(r.ok ? { text: t("set.saved") } : { text: t("common.error"), tone: "bad" });
            router.refresh();
          }}
        >
          <label className="field">
            <span>{t("common.name")}</span>
            <input className="input" name="name" defaultValue={user.name} required maxLength={60} />
          </label>
          <label className="field">
            <span>{t("set.currency")}</span>
            <select className="select" name="currency" defaultValue={user.currency}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.symbol}
                </option>
              ))}
            </select>
            <small className="faint">{t("set.currency.help")}</small>
          </label>
          <label className="field">
            <span>{t("set.monthStart")}</span>
            <select className="select" name="monthStart" defaultValue={user.monthStart}>
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <small className="faint">{t("set.monthStart.help")}</small>
          </label>
          <div>
            <button className="btn btn-primary" disabled={busy}>
              {busy && <span className="spinner" />} {t("common.save")}
            </button>
          </div>
        </form>
      </section>

      <section className="card card-pad set-block" data-reveal>
        <h2>
          {t("set.language")} & {t("set.theme")}
        </h2>
        <div className="set-row">
          <div className="seg" role="group" aria-label={t("set.language")}>
            {[
              ["en", "English"],
              ["ms", "Bahasa Melayu"],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={locale === k}
                onClick={async () => {
                  await setPrefs({ locale: k });
                  router.refresh();
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label={t("set.theme")}>
            {(["light", "dark", "system"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={th === k}
                onClick={() => {
                  setTh(k);
                  document.documentElement.dataset.theme = k;
                  void setPrefs({ theme: k });
                }}
              >
                {t(`set.theme.${k}`)}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card card-pad set-block" data-reveal>
        <div className="card-head">
          <h2>{t("set.categories")}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNewCat({ name: "", kind: "EXPENSE", color: COLORS[0], icon: "tag" })}>
            <Plus aria-hidden /> {t("set.categories.add")}
          </button>
        </div>
        {(["EXPENSE", "INCOME"] as const).map((k) => (
          <div key={k} className="set-cats">
            <small className="faint">{t(`kind.${k}`)}</small>
            <div className="set-cat-list">
              {cats
                .filter((c) => c.kind === k)
                .map((c) => (
                  <span key={c.id} className="set-cat">
                    <CatIcon icon={c.icon} color={c.color} size={24} />
                    {speak.cat(c)}
                  </span>
                ))}
            </div>
          </div>
        ))}
      </section>

      <section className="card card-pad set-block" data-reveal>
        <h2>{t("set.rules")}</h2>
        <p className="faint">{t("set.rules.help")}</p>
        {rules.length === 0 ? (
          <p className="faint">{t("set.rules.none")}</p>
        ) : (
          <ul className="rules">
            {rules.map((r) => {
              const c = cats.find((x) => x.id === r.categoryId);
              return (
                <li key={r.id}>
                  <code>{r.keyword}</code>
                  <span className="faint">→</span>
                  {c && <CatIcon icon={c.icon} color={c.color} size={22} />}
                  <span>{c ? speak.cat(c) : ""}</span>
                  <span className="faint num">{r.hits}×</span>
                  <button type="button" className="icon-btn" onClick={() => deleteRule(r.id)} aria-label={t("common.delete")}>
                    <X />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card card-pad set-block" data-reveal>
        <h2>{t("set.data")}</h2>
        <p className="faint set-rates">
          <Globe size={14} aria-hidden />{" "}
          {t("set.rates", { source: rates.source === "ecb" ? t("set.rates.ecb", { date: rates.date ?? "" }) : t("set.rates.builtin") })}
        </p>
        <div className="set-row">
          <a className="btn btn-ghost" href="/api/export">
            <Download aria-hidden /> {t("set.export")}
          </a>
        </div>
        {!user.demo && (
          <div className="danger">
            <p className="faint">{t("set.delete.confirm")}</p>
            <div className="set-row">
              <input className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE" aria-label="DELETE" style={{ maxWidth: 180 }} />
              <button
                type="button"
                className="btn btn-danger"
                disabled={confirm !== "DELETE"}
                onClick={async () => {
                  const r = await deleteAccount(confirm);
                  if (r.ok) await signOut({ callbackUrl: "/" });
                }}
              >
                <Trash2 aria-hidden /> {t("set.delete")}
              </button>
            </div>
          </div>
        )}
      </section>

      {newCat && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setNewCat(null)}>
          <form
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t("set.categories.add")}
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await addCategory(newCat);
              if (!r.ok) return toast({ text: t("common.error"), tone: "bad" });
              setNewCat(null);
            }}
          >
            <div className="dialog-head">
              <h2>{t("set.categories.add")}</h2>
            </div>
            <div className="dialog-body">
              <div className="seg">
                {(["EXPENSE", "INCOME"] as const).map((k) => (
                  <button key={k} type="button" aria-pressed={newCat.kind === k} onClick={() => setNewCat({ ...newCat, kind: k })}>
                    {t(`kind.${k}`)}
                  </button>
                ))}
              </div>
              <label className="field">
                <span>{t("common.name")}</span>
                <input className="input" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} required maxLength={40} autoFocus />
              </label>
              <div className="pickers">
                <div className="swatches" role="radiogroup" aria-label="Colour">
                  {COLORS.map((c) => (
                    <button key={c} type="button" role="radio" aria-checked={newCat.color === c} aria-label={c} style={{ background: c }} onClick={() => setNewCat({ ...newCat, color: c })} />
                  ))}
                </div>
                <div className="icon-pick" role="radiogroup" aria-label="Icon">
                  {ICON_CHOICES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={newCat.icon === n}
                      aria-label={n}
                      onClick={() => setNewCat({ ...newCat, icon: n })}
                      style={newCat.icon === n ? { color: newCat.color, borderColor: newCat.color } : undefined}
                    >
                      <Icon name={n} size={16} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="dialog-foot">
              <button type="button" className="btn btn-ghost" onClick={() => setNewCat(null)}>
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
