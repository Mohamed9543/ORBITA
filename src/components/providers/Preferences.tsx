"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { LANG_COOKIE, MESSAGES, THEME_KEY, formatter, type BodyText, type Locale } from "@/i18n";
import type { BodyId } from "@/lib/bodies";
import { RedisDataContext } from "./RedisDataContext";

type Theme = "light" | "dark";
type ThemeOrigin = { x: number; y: number };
const themeListeners = new Set<() => void>();
let activeTransition: ViewTransition | null = null;

/**
 * Theme lives on <html data-theme>, set before first paint by the inline script in the root layout.
 * This store only mirrors it so React can render the toggle; nothing in the tree re-mounts on change,
 * which keeps the WebGL scene, the camera, the simulated date and the selection intact.
 */
const themeStore = {
  get: (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark"),
  server: (): Theme => "dark",
  subscribe(cb: () => void) {
    themeListeners.add(cb);
    const mo = new MutationObserver(cb);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    // Follow the operating system until the visitor makes an explicit choice.
    const mq = matchMedia("(prefers-color-scheme: light)");
    const onOs = () => {
      if (!localStorage.getItem(THEME_KEY)) document.documentElement.dataset.theme = mq.matches ? "light" : "dark";
    };
    mq.addEventListener("change", onOs);
    return () => {
      themeListeners.delete(cb);
      mo.disconnect();
      mq.removeEventListener("change", onOs);
    };
  },
  set(t: Theme) {
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      /* private mode: the choice lasts for this page only */
    }
    document.documentElement.dataset.theme = t;
    themeListeners.forEach((listener) => listener());
  },
};

/** Reveal the new theme from the control that changed it, when view transitions are available. */
function setTheme(theme: Theme, origin?: ThemeOrigin) {
  const root = document.documentElement;
  if (themeStore.get() === theme) return;
  if (!origin || typeof document.startViewTransition !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    themeStore.set(theme);
    return;
  }
  activeTransition?.skipTransition();
  const { x, y } = origin;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.style.setProperty("--theme-origin-x", `${x}px`);
  root.style.setProperty("--theme-origin-y", `${y}px`);
  root.style.setProperty("--theme-radius", `${radius}px`);
  root.dataset.themeReveal = "true";
  const transition = document.startViewTransition(() => flushSync(() => themeStore.set(theme)));
  activeTransition = transition;
  const finish = () => {
    if (activeTransition !== transition) return;
    activeTransition = null;
    delete root.dataset.themeReveal;
    root.style.removeProperty("--theme-origin-x");
    root.style.removeProperty("--theme-origin-y");
    root.style.removeProperty("--theme-radius");
  };
  void transition.ready.catch(() => {});
  void transition.finished.then(finish, finish);
}

type Prefs = {
  locale: Locale;
  setLocale: (l: Locale) => void;
  theme: Theme;
  setTheme: (t: Theme, origin?: ThemeOrigin) => void;
};

const PrefsContext = createContext<Prefs | null>(null);

export function PreferencesProvider({ initialLocale, children }: { initialLocale: Locale; children: React.ReactNode }) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const theme = useSyncExternalStore(themeStore.subscribe, themeStore.get, themeStore.server);

  const setLocale = useCallback(
    (l: Locale) => {
      document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
      document.documentElement.lang = l;
      setLocaleState(l);
      // Server components (page titles) re-render with the new cookie; client state is preserved.
      router.refresh();
    },
    [router],
  );

  const value = useMemo(() => ({ locale, setLocale, theme, setTheme }), [locale, setLocale, theme]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs must be used inside <PreferencesProvider>");
  return ctx;
}

/** Messages, formatters and localized body texts for the current language. */
export function useI18n() {
  const { locale } = usePrefs();
  const data = useContext(RedisDataContext);
  // The connection screen uses only interface messages until Redis provides the body texts.
  return useMemo(() => ({ locale, t: MESSAGES[locale], fmt: formatter(locale), bodies: data?.text[locale] ?? {} as Record<BodyId, BodyText> }), [locale, data]);
}
