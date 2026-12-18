import { getT } from "@/lib/server";
import type { Key } from "@/lib/i18n";
import { Logo } from "./Logo";
import { LangSwitch } from "./LangSwitch";

const LINES = [
  ["grab rm23 semalam", "−RM 23.00", "transport"],
  ["nasi lemak 8.50", "−RM 8.50", "food"],
  ["gaji 6800", "+RM 6,800.00", "salary"],
  ["¥1280 ichiran ramen", "−RM 34.84", "food"],
  ["netflix 54.90 monthly", "−RM 54.90", "subscriptions"],
];

export async function AuthShell({ children }: { children: React.ReactNode }) {
  const t = await getT();
  return (
    <div className="auth">
      <div className="auth-left">
        <div className="auth-top">
          <Logo href="/" sub={t("app.tagline")} />
          <LangSwitch />
        </div>
        <main className="auth-main">{children}</main>
      </div>
      <aside className="auth-side" aria-hidden>
        <div className="auth-side-in">
          <p className="auth-quote">
            <span className="serif">{t("auth.side.title")}</span>
          </p>
          <p className="auth-quote-sub">{t("auth.side.body")}</p>
          <div className="auth-lines">
            {LINES.map(([typed, amt, cat], i) => (
              <div key={typed} className="auth-line" style={{ animationDelay: `${0.3 + i * 0.25}s` }}>
                <span className="mono">{typed}</span>
                <span className="auth-line-res">
                  <small>{t(`cat.${cat}` as Key)}</small>
                  <b className={`num ${amt.startsWith("+") ? "good" : ""}`}>{amt}</b>
                </span>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
