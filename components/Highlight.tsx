import type { Span } from "@/lib/parse";

/** Draws the typed text with the parts the parser understood marked in colour. */
export function Highlight({ text, spans }: { text: string; spans: Span[] }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  spans.forEach((s, i) => {
    if (s.start > at) out.push(text.slice(at, s.start));
    out.push(
      <mark key={i} className={`hl hl-${s.type}`}>
        {text.slice(s.start, s.end)}
      </mark>,
    );
    at = s.end;
  });
  if (at < text.length) out.push(text.slice(at));
  // A trailing space keeps the mirror's width in step with the input.
  return <>{out}&#8203;</>;
}
