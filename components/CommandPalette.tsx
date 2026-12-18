"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, CornerDownLeft, FileSpreadsheet, Languages, MessageCircle, Moon, Plus, Search, Settings } from "lucide-react";
import { NAV, useApp } from "./AppShell";
import { useI18n } from "./I18nProvider";
import { parseQuickAdd } from "@/lib/parse";
import { fromYmd } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type Item = { id: string; label: string; hint?: string; group: string; icon: React.ReactNode; run: () => void };

export function CommandPalette({ onClose, onAdd, onTheme, onLang }: { onClose: () => void; onAdd: (text: string) => void; onTheme: () => void; onLang: () => void }) {
  const { t, speak, currency, locale } = useI18n();
  const { cats, rules, today } = useApp();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const items = useMemo(() => {
    const go = (href: string) => () => {
      router.push(href);
      onClose();
    };
    const base: Item[] = [
      ...NAV.map((n) => {
        const I = n.icon;
        return { id: n.href, label: t(n.key), group: t("palette.go"), icon: <I size={16} />, run: go(n.href) };
      }),
      { id: "/settings", label: t("nav.settings"), group: t("palette.go"), icon: <Settings size={16} />, run: go("/settings") },
      { id: "scan", label: t("palette.scan"), group: t("palette.actions"), icon: <Camera size={16} />, run: go("/import?tab=receipt") },
      { id: "csv", label: t("palette.import"), group: t("palette.actions"), icon: <FileSpreadsheet size={16} />, run: go("/import?tab=csv") },
      { id: "new", label: t("palette.newTx"), hint: "N", group: t("palette.actions"), icon: <Plus size={16} />, run: () => onAdd("") },
      { id: "theme", label: t("palette.toggleTheme"), group: t("palette.actions"), icon: <Moon size={16} />, run: () => (onTheme(), onClose()) },
      { id: "lang", label: t("palette.toggleLang"), group: t("palette.actions"), icon: <Languages size={16} />, run: () => (onLang(), onClose()) },
    ];
    const needle = q.trim().toLowerCase();
    const found = needle ? base.filter((i) => i.label.toLowerCase().includes(needle)) : base;
    // Typing a payment straight into the palette offers to add it.
    const p = needle ? parseQuickAdd(q, { today: fromYmd(today), currency, categories: cats, rules }) : null;
    if (p && p.amount !== null) {
      const c = cats.find((x) => x.id === p.categoryId);
      found.unshift({
        id: "add",
        label: t("palette.addTx", { text: q.trim() }),
        hint: `${formatMoney(p.amount, p.currency, locale)}${c ? ` · ${speak.cat(c)}` : ""}`,
        group: t("palette.actions"),
        icon: <Plus size={16} />,
        run: () => onAdd(q.trim()),
      });
    } else if (needle && needle.length > 3 && /\?|berapa|how|can i|mampu|where|bila|what/.test(needle)) {
      found.unshift({
        id: "ask",
        label: `${t("nav.assistant")}: “${q.trim()}”`,
        group: t("palette.actions"),
        icon: <MessageCircle size={16} />,
        run: () => {
          router.push(`/assistant?q=${encodeURIComponent(q.trim())}`);
          onClose();
        },
      });
    }
    return found;
  }, [q, t, router, onClose, onAdd, onTheme, onLang, today, currency, cats, rules, locale, speak]);

  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(items.length - 1, s + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(0, s - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[sel]?.run();
    } else if (e.key === "Escape") onClose();
  };

  let lastGroup = "";
  return (
    <div className="overlay overlay-top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog palette" role="dialog" aria-modal="true" aria-label={t("palette.placeholder")}>
        <div className="palette-in">
          <Search size={18} aria-hidden />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder={t("palette.placeholder")}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={items[sel] ? `pi-${sel}` : undefined}
          />
          <span className="kbd">Esc</span>
        </div>
        <div className="palette-list" id="palette-list" role="listbox" ref={list}>
          {items.length === 0 && <p className="palette-empty faint">{t("palette.empty")}</p>}
          {items.map((it, i) => {
            const head = it.group !== lastGroup ? (lastGroup = it.group) : null;
            return (
              <div key={it.id}>
                {head && <div className="palette-group">{head}</div>}
                <div
                  id={`pi-${i}`}
                  data-i={i}
                  role="option"
                  aria-selected={i === sel}
                  className={`palette-item${i === sel ? " on" : ""}`}
                  onMouseMove={() => setSel(i)}
                  onClick={() => it.run()}
                >
                  <span className="palette-ic">{it.icon}</span>
                  <span className="palette-label">{it.label}</span>
                  {it.hint && <span className="palette-hint num">{it.hint}</span>}
                  {i === sel && <CornerDownLeft size={14} className="faint" aria-hidden />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
