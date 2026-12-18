import { getApp, getRules } from "@/lib/server-data";
import { getTheme, isDemo } from "@/lib/server";
import { I18nProvider } from "@/components/I18nProvider";
import { AppShell } from "@/components/AppShell";
import { ymd } from "@/lib/dates";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, ledger, locale, today, fx } = await getApp();
  const [rules, theme] = await Promise.all([getRules(user.id), getTheme()]);
  return (
    <I18nProvider locale={locale} currency={user.currency}>
      <AppShell
        user={{ name: user.name, email: isDemo(user.email) ? null : user.email, demo: isDemo(user.email) }}
        cats={ledger.cats}
        rules={rules.map((r) => ({ keyword: r.keyword, categoryId: r.categoryId }))}
        today={ymd(today)}
        rates={fx.rates}
        theme={theme}
      >
        {children}
      </AppShell>
    </I18nProvider>
  );
}
