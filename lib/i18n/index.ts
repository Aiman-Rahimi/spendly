import { en } from "./en";
import { ms } from "./ms";

export type Key = keyof typeof en;
export type Locale = "en" | "ms";
export type Dict = Record<Key, string>;

export const LOCALES: Locale[] = ["en", "ms"];
export const LOCALE_COOKIE = "spendly_locale";
export const THEME_COOKIE = "spendly_theme";

export const dictionaries: Record<Locale, Dict> = { en, ms };

export function isLocale(v: unknown): v is Locale {
  return v === "en" || v === "ms";
}

export function makeT(dict: Dict) {
  return (key: Key, vars?: Record<string, string | number>) => {
    let s = dict[key] ?? en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
}

export type T = ReturnType<typeof makeT>;
