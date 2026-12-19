"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRedisHealth } from "@/lib/client/hooks";

const NAV = [
  { href: "/", label: "Système solaire", short: "Système" },
  { href: "/comparer", label: "Comparer", short: "Comparer" },
  { href: "/donnees", label: "Données & Redis", short: "Redis" },
];

export function Header() {
  const path = usePathname();
  const redisUp = useRedisHealth();
  return (
    <header className="pointer-events-auto relative z-30 flex h-14 items-center gap-3 border-b sm:gap-6 border-rule/70 bg-sky/80 px-4 backdrop-blur-md sm:px-6">
      <Link href="/" className="flex items-baseline gap-2" aria-label="ORBITA, accueil">
        <Mark />
        <span className="font-serif text-base tracking-[0.12em] text-star sm:text-xl sm:tracking-[0.18em]">ORBITA</span>
      </Link>
      <nav aria-label="Modes d'exploration" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
        {NAV.map((n) => {
          const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap rounded-control px-3 py-1.5 text-sm transition-colors ${
                active ? "bg-dome-2 text-star" : "text-haze hover:text-star"
              }`}
            >
              <span className="hidden sm:inline">{n.label}</span>
              <span className="sm:hidden">{n.short}</span>
            </Link>
          );
        })}
      </nav>
      <Link
        href="/donnees"
        className="hidden items-center gap-2 text-sm text-haze hover:text-star sm:flex"
        title="État de la connexion Redis"
      >
        <span
          aria-hidden
          className={`h-2 w-2 rounded-full ${redisUp === null ? "bg-dim" : redisUp ? "bg-ok" : "bg-alert"}`}
        />
        {redisUp === null ? "Redis…" : redisUp ? "Redis connecté" : "Redis hors ligne"}
      </Link>
    </header>
  );
}

/** Logo: an orbit ellipse crossing a planet — drawn, not an icon-font glyph. */
function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden className="translate-y-[3px]">
      <ellipse cx="11" cy="11" rx="10" ry="4.2" transform="rotate(-24 11 11)" fill="none" stroke="#6f8cc9" strokeWidth="1.2" />
      <circle cx="11" cy="11" r="3.4" fill="#f2b45e" />
      <circle cx="19.3" cy="7.6" r="1.4" fill="#e7eaf3" />
    </svg>
  );
}
