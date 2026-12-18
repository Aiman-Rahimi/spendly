import { getApp, getRules } from "@/lib/server-data";
import { getTheme, isDemo } from "@/lib/server";
import { SettingsView } from "@/components/SettingsView";

export const metadata = { title: "Settings" };

export default async function Settings() {
  const { user, fx, locale } = await getApp();
  const [rules, theme] = await Promise.all([getRules(user.id), getTheme()]);
  return (
    <SettingsView
      user={{ name: user.name, currency: user.currency, monthStart: user.monthStart, demo: isDemo(user.email) }}
      rules={rules.map((r) => ({ id: r.id, keyword: r.keyword, categoryId: r.categoryId, hits: r.hits }))}
      rates={{ source: fx.source, date: fx.date }}
      theme={theme}
      locale={locale}
    />
  );
}
