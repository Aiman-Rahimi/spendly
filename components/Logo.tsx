import Link from "next/link";

/** The blue diamond from the first Spendly, drawn as a mark. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="mark">
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <path d="M16 6.5 25.5 16 16 25.5 6.5 16Z" fill="#fff" />
      <path className="mark-core" d="M16 12.2 19.8 16 16 19.8 12.2 16Z" fill="var(--accent)" />
    </svg>
  );
}

export function Logo({ href = "/", sub }: { href?: string; sub?: string }) {
  return (
    <Link href={href} className="logo" aria-label="Spendly">
      <Mark />
      <span className="logo-text">
        <b>Spendly</b>
        {sub && <small>{sub}</small>}
      </span>
    </Link>
  );
}
