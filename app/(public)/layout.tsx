import { getLocale } from "@/lib/server";
import { I18nProvider } from "@/components/I18nProvider";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <I18nProvider locale={locale} currency="MYR">
      {children}
    </I18nProvider>
  );
}
