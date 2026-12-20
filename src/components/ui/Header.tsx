"use client";
import { Database, Moon, Orbit, Scale, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n, usePrefs } from "@/components/providers/Preferences";
import { LOCALES } from "@/i18n";
import { useRedisHealth } from "@/lib/client/hooks";

const NAV = [
  { href: "/", key: "observatory", Icon: Orbit },
  { href: "/compare", key: "compare", Icon: Scale },
  { href: "/data", key: "data", Icon: Database },
] as const;

export function Header() {
  const path = usePathname();
  const redisUp = useRedisHealth();
  const { t } = useI18n();
  return (
    <header className="theme-fade relative z-30 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-page px-3 sm:gap-5 sm:px-5">
      <Link href="/" aria-label={t.nav.home} className="flex shrink-0 items-center gap-2.5 rounded-control pr-1">
        <Mark />
        <span className="hidden font-serif text-lg tracking-[0.22em] text-fg min-[400px]:inline sm:text-xl">ORBITA</span>
      </Link>

      <nav aria-label={t.nav.label} className="flex min-w-0 flex-1 justify-center sm:justify-start">
        <ul className="flex items-center gap-0.5 rounded-control sm:gap-1">
          {NAV.map(({ href, key, Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            const label = t.nav[key];
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  title={label}
                  className={`relative flex h-9 items-center gap-2 rounded-control px-2.5 text-sm transition-colors sm:px-3 ${
                    active ? "bg-raised text-fg" : "text-fg-2 hover:text-fg"
                  }`}
                >
                  <Icon size={16} aria-hidden className={active ? "text-accent" : ""} />
                  <span className="max-sm:sr-only">{label}</span>
                  {active && <span aria-hidden className="absolute inset-x-3 -bottom-[11px] h-0.5 rounded-full bg-accent" />}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Link
        href="/data"
        title={t.redisStatus.title}
        className="hidden items-center gap-2 rounded-control px-2 py-1 text-xs text-fg-2 transition-colors hover:text-fg lg:flex"
      >
        <span aria-hidden className={`h-2 w-2 rounded-full ${redisUp === null ? "bg-muted" : redisUp ? "bg-ok" : "bg-alert"}`} />
        {redisUp === null ? t.redisStatus.checking : redisUp ? t.redisStatus.up : t.redisStatus.down}
      </Link>

      <PrefsControls />
    </header>
  );
}

/** Theme toggle and language switch, grouped at the end of the header. Both expose their current state. */
function PrefsControls() {
  const { locale, setLocale, theme, setTheme } = usePrefs();
  const { t } = useI18n();
  const toLight = theme === "dark";
  return (
    <div role="group" aria-label={t.prefs.label} className="flex shrink-0 items-center gap-1 sm:gap-2">
      <div role="group" aria-label={t.prefs.language} className="inline-flex rounded-control border border-line bg-raised p-0.5">
        {LOCALES.map((l) => (
          <button
            key={l}
            type="button"
            lang={l}
            aria-pressed={locale === l}
            aria-label={t.prefs.languages[l]}
            title={t.prefs.languages[l]}
            onClick={() => locale !== l && setLocale(l)}
            className={`h-7 min-w-8 rounded-[6px] px-1.5 text-xs font-medium uppercase tracking-wide transition-colors ${
              locale === l ? "bg-surface text-fg shadow-sm" : "text-fg-2 hover:text-fg"
            }`}
          >
            {l}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setTheme(toLight ? "light" : "dark", { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
        }}
        aria-label={toLight ? t.prefs.toLight : t.prefs.toDark}
        title={toLight ? t.prefs.toLight : t.prefs.toDark}
        data-mode={theme}
        className="theme-switch"
      >
        <span aria-hidden className="theme-switch-thumb" />
        <Sun size={15} aria-hidden className="theme-switch-sun" />
        <Moon size={15} aria-hidden className="theme-switch-moon" />
      </button>
    </div>
  );
}

/** Logo: a planet on an inclined orbit with a small moon. Drawn in SVG, coloured by the theme tokens. */
function Mark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden className="shrink-0">
      <ellipse cx="13" cy="13" rx="11.5" ry="4.6" transform="rotate(-24 13 13)" fill="none" stroke="var(--color-orbit)" strokeWidth="1.2" />
      <circle cx="13" cy="13" r="4.2" fill="var(--color-accent)" />
      <circle cx="22.6" cy="8.9" r="1.6" fill="var(--color-fg)" />
    </svg>
  );
}
