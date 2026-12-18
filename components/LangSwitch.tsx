"use client";
import { useRouter } from "next/navigation";
import { Languages, Moon, Sun } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { setPrefs } from "@/app/actions";

export function LangSwitch({ theme = false }: { theme?: boolean }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  return (
    <div className="tools">
      {theme && (
        <button
          type="button"
          className="icon-btn"
          aria-label={t("common.theme")}
          onClick={() => {
            const root = document.documentElement;
            const dark = root.dataset.theme === "dark" || (root.dataset.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
            const next = dark ? "light" : "dark";
            root.classList.add("theme-shift");
            root.dataset.theme = next;
            setTimeout(() => root.classList.remove("theme-shift"), 400);
            void setPrefs({ theme: next });
          }}
        >
          <Sun className="only-dark" />
          <Moon className="only-light" />
        </button>
      )}
      <button
        type="button"
        className="icon-btn lang-btn"
        aria-label={t("common.language")}
        onClick={async () => {
          await setPrefs({ locale: locale === "en" ? "ms" : "en" });
          router.refresh();
        }}
      >
        <Languages />
        <span>{t("common.languageShort")}</span>
      </button>
    </div>
  );
}
