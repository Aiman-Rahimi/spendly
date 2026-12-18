"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard, ListOrdered, Gauge, CalendarClock, Target, Lightbulb, MessageCircle, ScanLine, Settings, LogOut, Plus, Search, Moon, Sun, Languages, X,
} from "lucide-react";
import { useI18n } from "./I18nProvider";
import { Logo } from "./Logo";
import { QuickAdd } from "./QuickAdd";
import { CommandPalette } from "./CommandPalette";
import { setPrefs } from "@/app/actions";
import type { Cat } from "@/lib/finance";
import type { Rule } from "@/lib/parse";
import type { Key } from "@/lib/i18n";

type Toast = { id: number; text: string; sub?: string; undo?: () => Promise<void> | void; tone?: "good" | "bad" };
type AppCtx = {
  cats: Cat[];
  rules: Rule[];
  today: string;
  rates: Record<string, number>;
  openAdd: (text?: string) => void;
  toast: (t: Omit<Toast, "id">) => void;
};
const App = createContext<AppCtx | null>(null);
export const useApp = () => {
  const v = useContext(App);
  if (!v) throw new Error("useApp outside AppShell");
  return v;
};

export const NAV: { href: string; key: Key; icon: typeof LayoutDashboard }[] = [
  { href: "/dashboard", key: "nav.dashboard", icon: LayoutDashboard },
  { href: "/transactions", key: "nav.transactions", icon: ListOrdered },
  { href: "/import", key: "nav.import", icon: ScanLine },
  { href: "/budgets", key: "nav.budgets", icon: Gauge },
  { href: "/bills", key: "nav.bills", icon: CalendarClock },
  { href: "/goals", key: "nav.goals", icon: Target },
  { href: "/insights", key: "nav.insights", icon: Lightbulb },
  { href: "/assistant", key: "nav.assistant", icon: MessageCircle },
];

const navFor = (...hrefs: string[]) => hrefs.map((h) => NAV.find((n) => n.href === h)!);

function useTheme(initial: string) {
  const [theme, setTheme] = useState(initial);
  const dark = () =>
    theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const toggle = () => {
    const next = dark() ? "light" : "dark";
    const root = document.documentElement;
    root.classList.add("theme-shift");
    root.dataset.theme = next;
    setTheme(next);
    window.setTimeout(() => root.classList.remove("theme-shift"), 400);
    void setPrefs({ theme: next });
  };
  return { theme, toggle, isDark: dark };
}

export function AppShell({
  children,
  user,
  cats,
  rules,
  today,
  rates,
  theme: initialTheme,
}: {
  children: React.ReactNode;
  user: { name: string; email: string | null; demo: boolean };
  cats: Cat[];
  rules: Rule[];
  today: string;
  rates: Record<string, number>;
  theme: string;
}) {
  const { t, locale } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const [adding, setAdding] = useState<string | null>(null);
  const [palette, setPalette] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const { toggle: toggleTheme } = useTheme(initialTheme);

  const toast = useCallback((x: Omit<Toast, "id">) => {
    const id = ++seq.current;
    setToasts((ts) => [...ts.slice(-2), { ...x, id }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((y) => y.id !== id)), x.undo ? 6500 : 4000);
  }, []);
  const openAdd = useCallback((text = "") => setAdding(text), []);

  const switchLang = async () => {
    await setPrefs({ locale: locale === "en" ? "ms" : "en" });
    router.refresh();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.closest("input, textarea, select, [contenteditable]") !== null);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      } else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setAdding("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const initials = user.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <App.Provider value={{ cats, rules, today, rates, openAdd, toast }}>
      <a href="#main" className="skip">
        {t("common.skip")}
      </a>
      <div className="shell">
        <aside className="side" aria-label="Spendly">
          <div className="side-top">
            <Logo href="/dashboard" />
          </div>
          <button type="button" className="side-search" onClick={() => setPalette(true)}>
            <Search size={15} aria-hidden />
            <span>{t("palette.placeholder").split("…")[0].split(",")[0]}</span>
            <span className="kbd">{isMac ? "⌘" : "Ctrl"}</span>
            <span className="kbd">K</span>
          </button>
          <nav className="side-nav" aria-label={t("nav.menu")}>
            <div className="side-label">{t("nav.menu")}</div>
            {NAV.map((n) => {
              const active = path === n.href || path.startsWith(n.href + "/");
              const I = n.icon;
              return (
                <Link key={n.href} href={n.href} className={`side-link${active ? " on" : ""}`} aria-current={active ? "page" : undefined}>
                  <I size={17} aria-hidden />
                  <span>{t(n.key)}</span>
                </Link>
              );
            })}
          </nav>
          <button type="button" className="btn btn-primary side-add" onClick={() => setAdding("")}>
            <Plus aria-hidden /> {t("quick.title")}
          </button>
          <div className="side-bottom">
            <div className="side-tools">
              <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={t("common.theme")} title={t("common.theme")}>
                <Sun className="only-dark" />
                <Moon className="only-light" />
              </button>
              <button type="button" className="icon-btn lang-btn" onClick={switchLang} aria-label={t("common.language")} title={t("common.language")}>
                <Languages />
                <span>{t("common.languageShort")}</span>
              </button>
              <Link href="/settings" className={`icon-btn${path === "/settings" ? " on" : ""}`} aria-label={t("nav.settings")} title={t("nav.settings")}>
                <Settings />
              </Link>
              <button type="button" className="icon-btn" onClick={() => signOut({ callbackUrl: "/" })} aria-label={t("nav.signout")} title={t("nav.signout")}>
                <LogOut />
              </button>
            </div>
            <Link href="/settings" className="me">
              <span className="avatar" aria-hidden>
                {initials}
              </span>
              <span className="me-text">
                <b>{user.name}</b>
                <small>{user.demo ? "Demo sandbox" : user.email}</small>
              </span>
            </Link>
          </div>
        </aside>

        <main id="main" className="main" tabIndex={-1}>
          {children}
        </main>

        <nav className="tabbar" aria-label={t("nav.menu")}>
          {NAV.slice(0, 2).map((n) => (
            <TabLink key={n.href} n={n} path={path} label={t(n.key)} />
          ))}
          <button type="button" className="tab-add" onClick={() => setAdding("")} aria-label={t("quick.title")}>
            <Plus aria-hidden />
          </button>
          {navFor("/insights", "/assistant").map((n) => (
            <TabLink key={n.href} n={n} path={path} label={t(n.key)} />
          ))}
        </nav>
        <MobileMore path={path} onPalette={() => setPalette(true)} onTheme={toggleTheme} onLang={switchLang} />
      </div>

      {adding !== null && <QuickAdd modal initial={adding} onClose={() => setAdding(null)} />}
      {palette && (
        <CommandPalette
          onClose={() => setPalette(false)}
          onAdd={(text) => {
            setPalette(false);
            setAdding(text);
          }}
          onTheme={toggleTheme}
          onLang={switchLang}
        />
      )}

      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((x) => (
          <div key={x.id} className={`toast${x.tone === "bad" ? " toast-bad" : ""}`}>
            <div>
              <b>{x.text}</b>
              {x.sub && <small>{x.sub}</small>}
            </div>
            {x.undo && (
              <button
                type="button"
                className="toast-undo"
                onClick={async () => {
                  setToasts((ts) => ts.filter((y) => y.id !== x.id));
                  await x.undo!();
                }}
              >
                {t("common.undo")}
              </button>
            )}
            <button type="button" className="toast-x" aria-label={t("common.close")} onClick={() => setToasts((ts) => ts.filter((y) => y.id !== x.id))}>
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </App.Provider>
  );
}

function TabLink({ n, path, label }: { n: (typeof NAV)[number]; path: string; label: string }) {
  const I = n.icon;
  const on = path === n.href;
  return (
    <Link href={n.href} className={`tab${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
      <I size={20} aria-hidden />
      <span>{label}</span>
    </Link>
  );
}

/** On phones, the pages that do not fit in the tab bar sit in a small top bar. */
function MobileMore({ path, onPalette, onTheme, onLang }: { path: string; onPalette: () => void; onTheme: () => void; onLang: () => void }) {
  const { t } = useI18n();
  return (
    <header className="mtop">
      <Logo href="/dashboard" />
      <div className="mtop-links">
        {navFor("/budgets", "/bills", "/goals").map((n) => {
          const I = n.icon;
          return (
            <Link key={n.href} href={n.href} className={`icon-btn${path === n.href ? " on" : ""}`} aria-label={t(n.key)}>
              <I />
            </Link>
          );
        })}
        <button type="button" className="icon-btn" onClick={onPalette} aria-label={t("palette.placeholder")}>
          <Search />
        </button>
        <button type="button" className="icon-btn" onClick={onTheme} aria-label={t("common.theme")}>
          <Sun className="only-dark" />
          <Moon className="only-light" />
        </button>
        <button type="button" className="icon-btn" onClick={onLang} aria-label={t("common.language")}>
          <Languages />
        </button>
        <Link href="/settings" className={`icon-btn${path === "/settings" ? " on" : ""}`} aria-label={t("nav.settings")}>
          <Settings />
        </Link>
      </div>
    </header>
  );
}
