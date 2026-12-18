import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Check, CodeXml, Globe, Languages, Lock, MessageCircle, Sparkles, TrendingUp, Wand2 } from "lucide-react";
import { getLocale, getUser } from "@/lib/server";
import { makeSpeak } from "@/lib/speak";
import { KEYWORDS } from "@/lib/categories";
import { CURRENCIES } from "@/lib/money";
import { Logo } from "@/components/Logo";
import { LangSwitch } from "@/components/LangSwitch";
import { DemoButton } from "@/components/AuthForm";
import { ChatLoop, Converter, ForecastArt, InsightReel, LiveDemo, Marquee, Stat } from "@/components/Landing";

const PHRASES = [
  "kopi o ais 2.80",
  "¥1280 ichiran ramen",
  "S$6.50 chicken rice",
  "£3.20 tube oyster",
  "gaji 6800",
  "€4.20 croissant",
  "₩9000 bibimbap",
  "฿60 pad thai",
  "grab rm23 semalam",
  "$15.49 netflix monthly",
  "Rp45000 nasi goreng",
  "zakat 180",
  "sewa 1350 setiap bulan",
  "₱180 jollibee",
  "A$5.50 flat white",
];

export default async function Home() {
  if (await getUser()) redirect("/dashboard");
  const locale = await getLocale();
  const s = makeSpeak(locale, "MYR");
  const { t } = s;
  const words = Object.values(KEYWORDS).reduce((a, m) => a + Object.keys(m).length, 0);

  const chat = [
    {
      q: "ask.q.afford" as const,
      a: t("ask.afford.yes", { safe: s.money(1240), amt: s.money(800), after: s.money(440), perDay: s.money(31.43), days: 14, saving: "" }),
      stat: [t("ask.afford.stat"), s.money(1240)] as [string, string],
    },
    {
      q: "ask.q.food" as const,
      a: t("ask.cat", { cat: t("cat.food"), when: t("ask.when.lastMonth"), amt: s.money(1586.4), n: 74 }) + " " + t("ask.cat.prev", { amt: s.money(1702.1) }),
      bars: [
        { label: "Dinner with friends", v: 238, d: s.money(238), c: "#f47230" },
        { label: "Steamboat", v: 164, d: s.money(164), c: "#f47230" },
        { label: "Banana leaf rice", v: 96, d: s.money(96), c: "#f47230" },
      ],
    },
    {
      q: "ask.q.save" as const,
      a: t("ask.save.intro") + "\n" + t("ask.save.line", { cat: t("cat.food"), avg: s.money(1640), cut: s.money(246), year: s.money(2952) }),
      bars: [
        { label: t("cat.food"), v: 1640, d: s.money(1640), c: "#f47230" },
        { label: t("cat.shopping"), v: 520, d: s.money(520), c: "#ec4647" },
        { label: t("cat.transport"), v: 610, d: s.money(610), c: "#257de0" },
      ],
    },
  ];

  const reel = [
    { icon: "gauge", tone: "warn" as const, title: t("ins.risk.title", { cat: t("cat.food"), amt: s.money(96) }), body: t("ins.risk.body.date", { date: "30 Dec", perDay: s.money(46.9) }) },
    { icon: "repeat", tone: "info" as const, title: t("ins.sub.title", { note: "YouTube Premium", amt: s.money(23.9) }), body: t("ins.sub.body", { months: 4, year: s.money(286.8) }) },
    { icon: "trend-down", tone: "good" as const, title: t("ins.pace.less", { pct: "12%" }), body: t("ins.pace.body", { now: s.money(2140), then: s.money(2432), day: 14 }) },
    { icon: "coffee", tone: "info" as const, title: t("ins.coffee.title", { n: 13, amt: s.money(148.17) }), body: t("ins.coffee.body", { year: s.money(592.68) }) },
    { icon: "target", tone: "good" as const, title: t("ins.goal.eta", { name: "Umrah 2027", date: "Oct 2027" }), body: t("ins.goal.eta.body", { now: s.money(750) }) },
    { icon: "flame", tone: "warn" as const, title: t("ins.spike.title", { cat: t("cat.shopping"), x: "2.4" }), body: t("ins.spike.body", { spent: s.money(666), usual: s.money(280) }) },
  ];

  return (
    <div className="land">
      <header className="land-nav">
        <Logo href="/" sub={t("app.tagline")} />
        <nav className="land-links" aria-label="Spendly">
          <a href="#features">{t("landing.nav.features")}</a>
          <a href="#assistant">{t("landing.nav.assistant")}</a>
          <a href="#currencies">{t("landing.nav.currencies")}</a>
        </nav>
        <div className="land-right">
          <LangSwitch theme />
          <Link href="/login" className="btn btn-quiet">
            {t("landing.login")}
          </Link>
          <Link href="/register" className="btn btn-ghost land-hide-sm">
            {t("landing.start")}
          </Link>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-bg" aria-hidden>
            <span className="hd hd1" />
            <span className="hd hd2" />
            <span className="hd hd3" />
          </div>
          <div className="hero-copy">
            <p className="eyebrow rise">
              <Sparkles size={14} aria-hidden /> {t("landing.eyebrow")}
            </p>
            <h1 className="rise" style={{ animationDelay: "80ms" }}>
              {t("landing.title.a")} <span className="serif hero-accent">{t("landing.title.b")}</span>
            </h1>
            <p className="hero-sub rise" style={{ animationDelay: "160ms" }}>
              {t("landing.sub")}
            </p>
            <div className="hero-cta rise" style={{ animationDelay: "240ms" }}>
              <DemoButton className="btn btn-primary btn-lg" label={t("landing.demo")} />
              <Link href="/register" className="btn btn-ghost btn-lg">
                {t("landing.start")} <ArrowRight aria-hidden />
              </Link>
            </div>
            <ul className="hero-ticks rise" style={{ animationDelay: "320ms" }}>
              <li>
                <Check size={14} aria-hidden /> {t("landing.demoNote")}
              </li>
              <li>
                <Check size={14} aria-hidden /> {t("landing.hero.badge")}
              </li>
            </ul>
          </div>
          <div className="hero-demo rise" style={{ animationDelay: "200ms" }}>
            <LiveDemo />
          </div>
        </section>

        <section aria-label={t("landing.marquee")}>
          <Marquee items={PHRASES} />
        </section>

        <section className="stats">
          <Stat value={CURRENCIES.length} label={t("landing.stats.currencies")} />
          <Stat value={2} label={t("landing.stats.languages")} />
          <Stat value={words} suffix="+" label={t("landing.stats.keywords")} />
          <div className="stat" data-reveal>
            <span className="stat-num num">{t("landing.free")}</span>
            <span className="stat-label">{t("landing.stats.cost")}</span>
          </div>
        </section>

        <section className="feat" id="features">
          <div className="feat-copy" data-reveal>
            <p className="kicker">
              <Wand2 size={14} aria-hidden /> {t("landing.f1.kicker")}
            </p>
            <h2>{t("landing.f1.title")}</h2>
            <p>{t("landing.f1.body")}</p>
          </div>
          <div className="feat-art parse-art" data-reveal style={{ ["--d" as string]: "120ms" }}>
            {[
              ["grab", "rm23", "semalam"],
              ["netflix", "54.90", "monthly"],
              ["¥1280", "ramen", "last friday"],
            ].map((parts, i) => (
              <div key={i} className="parse-line card" style={{ animationDelay: `${i * 0.6}s` }}>
                {parts.map((p, k) => (
                  <mark key={k} className={`hl hl-${/\d/.test(p) ? "amount" : /semalam|friday|monthly/.test(p) ? (p === "monthly" ? "recurring" : "date") : "category"} parse-word`} style={{ animationDelay: `${i * 0.6 + k * 0.18}s` }}>
                    {p}
                  </mark>
                ))}
              </div>
            ))}
            <div className="parse-key faint">
              <span>
                <i className="k-amount" /> {t("landing.parsed.amount")}
              </span>
              <span>
                <i className="k-category" /> {t("landing.parsed.category")}
              </span>
              <span>
                <i className="k-date" /> {t("landing.parsed.date")}
              </span>
              <span>
                <i className="k-recurring" /> {t("landing.parsed.repeat")}
              </span>
            </div>
          </div>
        </section>

        <section className="feat feat-flip">
          <div className="feat-copy" data-reveal>
            <p className="kicker">
              <TrendingUp size={14} aria-hidden /> {t("landing.f2.kicker")}
            </p>
            <h2>{t("landing.f2.title")}</h2>
            <p>{t("landing.f2.body")}</p>
          </div>
          <div className="feat-art" data-reveal style={{ ["--d" as string]: "120ms" }}>
            <ForecastArt />
          </div>
        </section>

        <section className="feat" id="assistant">
          <div className="feat-copy" data-reveal>
            <p className="kicker">
              <MessageCircle size={14} aria-hidden /> {t("landing.f3.kicker")}
            </p>
            <h2>{t("landing.f3.title")}</h2>
            <p>{t("landing.f3.body")}</p>
            <p className="feat-note">
              <Lock size={13} aria-hidden /> {t("ask.privacy")}
            </p>
          </div>
          <div className="feat-art" data-reveal style={{ ["--d" as string]: "120ms" }}>
            <ChatLoop script={chat} />
          </div>
        </section>

        <section className="feat feat-flip" id="currencies">
          <div className="feat-copy" data-reveal>
            <p className="kicker">
              <Globe size={14} aria-hidden /> {t("landing.f4.kicker")}
            </p>
            <h2>{t("landing.f4.title")}</h2>
            <p>{t("landing.f4.body")}</p>
            <div className="flags">
              {CURRENCIES.map((c) => (
                <span key={c.code} className="chip">
                  <b className="num">{c.symbol}</b> {c.code}
                </span>
              ))}
            </div>
          </div>
          <div className="feat-art" data-reveal style={{ ["--d" as string]: "120ms" }}>
            <Converter />
          </div>
        </section>

        <section className="feat">
          <div className="feat-copy" data-reveal>
            <p className="kicker">
              <Sparkles size={14} aria-hidden /> {t("landing.f5.kicker")}
            </p>
            <h2>{t("landing.f5.title")}</h2>
            <p>{t("landing.f5.body")}</p>
            <p className="feat-note">
              <Languages size={13} aria-hidden /> English · Bahasa Melayu
            </p>
          </div>
          <div className="feat-art" data-reveal style={{ ["--d" as string]: "120ms" }}>
            <InsightReel items={reel} />
          </div>
        </section>

        <section className="cta" data-reveal>
          <div className="cta-mark" aria-hidden />
          <h2>
            <span className="serif">{t("landing.cta.title")}</span>
          </h2>
          <p>{t("landing.cta.body")}</p>
          <div className="hero-cta">
            <DemoButton className="btn btn-primary btn-lg" label={t("landing.demo")} />
            <Link href="/register" className="btn btn-ghost btn-lg">
              {t("landing.start")}
            </Link>
          </div>
        </section>
      </main>

      <footer className="land-foot">
        <Logo href="/" />
        <p className="faint">{t("landing.footer")}</p>
        <a className="link" href="https://github.com/Aiman-Rahimi/spendly" target="_blank" rel="noreferrer">
          <CodeXml size={14} aria-hidden /> {t("landing.footer.source")}
        </a>
      </footer>
    </div>
  );
}
