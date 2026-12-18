"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Lock } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { Mark } from "./Logo";
import { MiniBars } from "./charts";
import { askSpendly } from "@/app/actions";
import { STARTERS, type Answer } from "@/lib/ask";
import { useReducedMotion } from "./motion";

type Msg = { id: number; role: "me" | "bot"; text: string; answer?: Answer };

/** Reveals text a few characters at a time, like someone typing. */
function Typed({ text, onDone }: { text: string; onDone?: () => void }) {
  const reduced = useReducedMotion();
  const [n, setN] = useState(reduced ? text.length : 0);
  useEffect(() => {
    if (reduced) {
      setN(text.length);
      onDone?.();
      return;
    }
    let i = 0;
    const id = window.setInterval(() => {
      i += Math.max(2, Math.round(text.length / 60));
      setN(Math.min(text.length, i));
      if (i >= text.length) {
        window.clearInterval(id);
        onDone?.();
      }
    }, 16);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, reduced]);
  return (
    <>
      {text.slice(0, n)}
      {n < text.length && <span className="caret" aria-hidden />}
    </>
  );
}

export function Assistant({ name, initial }: { name: string; initial: string }) {
  const { t } = useI18n();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [settled, setSettled] = useState<Set<number>>(new Set());
  const seq = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const asked = useRef(false);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setQ("");
    setBusy(true);
    setMsgs((m) => [...m, { id: ++seq.current, role: "me", text: question }]);
    const started = Date.now();
    const answer = await askSpendly(question);
    // A short pause reads as "working it out" rather than a canned reply.
    await new Promise((r) => setTimeout(r, Math.max(0, 450 - (Date.now() - started))));
    setMsgs((m) => [...m, { id: ++seq.current, role: "bot", text: answer.text, answer }]);
    setBusy(false);
  }

  useEffect(() => {
    if (initial && !asked.current) {
      asked.current = true;
      void send(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, busy, settled]);

  const last = [...msgs].reverse().find((m) => m.role === "bot");
  const suggestions = last?.answer?.suggestions ?? STARTERS;

  return (
    <div className="page chat-page">
      <header className="page-head rise">
        <div>
          <h1>{t("ask.title")}</h1>
          <p>{t("ask.sub")}</p>
        </div>
      </header>

      <section className="card chat rise" style={{ animationDelay: "60ms" }}>
        <div className="chat-log" aria-live="polite">
          <div className="msg bot">
            <span className="msg-av">
              <Mark size={28} />
            </span>
            <div className="msg-body">
              <p>
                {t("ask.hi", { name })} {t("ask.hello")}
              </p>
            </div>
          </div>
          {msgs.map((m) =>
            m.role === "me" ? (
              <div key={m.id} className="msg me">
                <div className="msg-body">
                  <p>{m.text}</p>
                </div>
              </div>
            ) : (
              <div key={m.id} className="msg bot">
                <span className="msg-av">
                  <Mark size={28} />
                </span>
                <div className="msg-body">
                  <p className="msg-text">
                    <Typed text={m.text} onDone={() => setSettled((s) => new Set(s).add(m.id))} />
                  </p>
                  {settled.has(m.id) && m.answer?.stat && (
                    <div className={`msg-stat ${m.answer.stat.tone ?? ""}`}>
                      <small>{m.answer.stat.label}</small>
                      <b className="num">{m.answer.stat.value}</b>
                    </div>
                  )}
                  {settled.has(m.id) && m.answer?.bars && m.answer.bars.length > 0 && (
                    <div className="msg-bars">
                      <MiniBars rows={m.answer.bars} />
                    </div>
                  )}
                </div>
              </div>
            ),
          )}
          {busy && (
            <div className="msg bot">
              <span className="msg-av">
                <Mark size={28} />
              </span>
              <div className="msg-body">
                <span className="dots" aria-label={t("ask.thinking")}>
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            </div>
          )}
          <div ref={end} />
        </div>

        <div className="chat-foot">
          <div className="chat-sugs">
            {suggestions.map((k) => (
              <button key={k} type="button" className="chip" onClick={() => send(t(k))} disabled={busy}>
                {t(k)}
              </button>
            ))}
          </div>
          <form
            className="chat-in"
            onSubmit={(e) => {
              e.preventDefault();
              void send(q);
            }}
          >
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ask.placeholder")} aria-label={t("ask.placeholder")} maxLength={300} autoFocus />
            <button className="btn btn-primary" disabled={busy || !q.trim()} aria-label={t("ask.send")}>
              <ArrowUp aria-hidden />
            </button>
          </form>
          <p className="chat-privacy faint">
            <Lock size={12} aria-hidden /> {t("ask.privacy")}
          </p>
        </div>
      </section>
    </div>
  );
}
