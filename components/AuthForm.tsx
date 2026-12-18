"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { ArrowRight, Sparkles } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { createDemo, register } from "@/app/actions";
import { CURRENCIES } from "@/lib/money";
import type { Key } from "@/lib/i18n";

export function DemoButton({ className = "btn btn-ghost btn-lg", label }: { className?: string; label?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          const res = await createDemo();
          if (!res.ok) {
            setBusy(false);
            setErr(t(res.error === "limited" ? "auth.error.limited" : "common.error"));
            return;
          }
          const s = await signIn("credentials", { email: res.email, password: res.password, redirect: false });
          if (s?.ok) router.push("/dashboard");
          else {
            setBusy(false);
            setErr(t("common.error"));
          }
        }}
      >
        {busy ? <span className="spinner" /> : <Sparkles aria-hidden />}
        {busy ? t("auth.demo.loading") : (label ?? t("auth.demo"))}
      </button>
      {err && (
        <p className="form-err" role="alert">
          {err}
        </p>
      )}
    </>
  );
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "");
    const password = String(f.get("password") ?? "");
    setBusy(true);
    setErr(null);
    if (mode === "register") {
      const r = await register({ name: String(f.get("name") ?? ""), email, password, currency: String(f.get("currency") ?? "MYR") as "MYR" });
      if (!r.ok) {
        setBusy(false);
        const map: Record<string, Key> = { taken: "auth.error.taken", weak: "auth.error.weak", name: "auth.error.name", email: "auth.error.email", limited: "auth.error.limited" };
        setErr(t(map[r.error] ?? "common.error"));
        return;
      }
    }
    const s = await signIn("credentials", { email, password, redirect: false });
    if (s?.ok) {
      router.push("/dashboard");
      router.refresh();
      return;
    }
    setBusy(false);
    setErr(t(s?.error === "limited" ? "auth.error.limited" : "auth.error.invalid"));
  }

  return (
    <div className="auth-card rise">
      <h1>{t(mode === "login" ? "auth.login.title" : "auth.register.title")}</h1>
      <p className="muted">{t(mode === "login" ? "auth.login.sub" : "auth.register.sub")}</p>
      <form className="auth-form" onSubmit={onSubmit} noValidate={false}>
        {mode === "register" && (
          <label className="field">
            <span>{t("auth.name")}</span>
            <input className="input" name="name" required maxLength={60} autoComplete="name" />
          </label>
        )}
        <label className="field">
          <span>{t("auth.email")}</span>
          <input className="input" name="email" type="email" required autoComplete="email" maxLength={200} />
        </label>
        <label className="field">
          <span>{t("auth.password")}</span>
          <input className="input" name="password" type="password" required minLength={mode === "register" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        </label>
        {mode === "register" && (
          <label className="field">
            <span>{t("auth.currency")}</span>
            <select className="select" name="currency" defaultValue="MYR">
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.symbol}
                </option>
              ))}
            </select>
          </label>
        )}
        {err && (
          <p className="form-err" role="alert">
            {err}
          </p>
        )}
        <button className="btn btn-primary btn-lg" disabled={busy}>
          {busy ? <span className="spinner" /> : null}
          {t(mode === "login" ? "auth.login" : "auth.register")}
          {!busy && <ArrowRight aria-hidden />}
        </button>
      </form>
      <div className="auth-or">
        <span>{t("auth.or")}</span>
      </div>
      <DemoButton className="btn btn-ghost btn-lg auth-demo" />
      <p className="auth-switch muted">
        {mode === "login" ? t("auth.noAccount") : t("auth.haveAccount")}{" "}
        <Link className="link" href={mode === "login" ? "/register" : "/login"}>
          {t(mode === "login" ? "auth.register" : "auth.login")}
        </Link>
      </p>
    </div>
  );
}
