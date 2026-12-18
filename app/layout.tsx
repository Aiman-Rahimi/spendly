import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Instrument_Serif } from "next/font/google";
import { getLocale, getT, getTheme } from "@/lib/server";
import { RevealObserver } from "@/components/motion";
import "./globals.css";
import "./app.css";
import "./landing.css";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["italic", "normal"], variable: "--font-serif", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-mono", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: { default: "Spendly · Personal finance in any currency", template: "%s · Spendly" },
    description: t("app.description"),
    icons: { icon: "/icon.svg" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#161616" },
  ],
};

// Runs before paint: marks JS as available and tells the server the visitor's time zone.
const boot = `document.documentElement.classList.add('js');try{document.cookie='spendly_tz='+new Date().getTimezoneOffset()+';path=/;max-age=31536000;samesite=lax'}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  return (
    <html lang={locale === "ms" ? "ms" : "en"} data-theme={theme} className={`${sans.variable} ${serif.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>
        {children}
        <RevealObserver />
      </body>
    </html>
  );
}
