"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/** True when the visitor asked their system for less motion. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

/** Fades sections in as they scroll into view. Content stays visible if scripts never run. */
export function RevealObserver() {
  const path = usePathname();
  useEffect(() => {
    const scan = () => {
      const els = [...document.querySelectorAll<HTMLElement>("[data-reveal]:not(.in)")];
      if (!("IntersectionObserver" in window)) {
        els.forEach((el) => el.classList.add("in"));
        return null;
      }
      const io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
      );
      els.forEach((el) => io.observe(el));
      return io;
    };
    const io = scan();
    // Sections that stream in after the first paint.
    const t = window.setTimeout(() => {
      io?.disconnect();
      scan();
    }, 400);
    return () => {
      window.clearTimeout(t);
      io?.disconnect();
    };
  }, [path]);
  return null;
}

/** Animates a number from its previous value to the new one. Format is applied on every frame. */
export function Ticker({ value, format, duration = 900, className }: { value: number; format: (n: number) => string; duration?: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef<number | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    let raf = 0;
    const run = () => {
      const start = from.current ?? 0;
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / duration);
        const e = 1 - Math.pow(1 - p, 4);
        setShown(start + (value - start) * e);
        if (p < 1) raf = requestAnimationFrame(tick);
        else from.current = value;
      };
      raf = requestAnimationFrame(tick);
    };
    if (from.current === null && el) {
      // First time: wait until it is on screen.
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        run();
      });
      io.observe(el);
      return () => {
        io.disconnect();
        cancelAnimationFrame(raf);
      };
    }
    run();
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <span ref={ref} className={className}>
      {format(shown)}
    </span>
  );
}
