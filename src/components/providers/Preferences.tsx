"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { BODY_TEXT, LANG_COOKIE, MESSAGES, THEME_KEY, formatter, type Locale } from "@/i18n";

type Theme = "light" | "dark";

/**
 * Theme lives on <html data-theme>, set before first paint by the inline script in the root layout.
 * This store only mirrors it so React can render the toggle; nothing in the tree re-mounts on change,
 * which keeps the WebGL scene, the camera, the simulated date and the selection intact.
 */
const themeStore = {
  get: (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark"),
  server: (): Theme => "dark",
  subscribe(cb: () => void) {
    const mo = new MutationObserver(cb);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    // Follow the operating system until the visitor makes an explicit choice.
    const mq = matchMedia("(prefers-color-scheme: light)");
    const onOs = () => {
      if (!localStorage.getItem(THEME_KEY)) document.documentElement.dataset.theme = mq.matches ? "light" : "dark";
    };
    mq.addEventListener("change", onOs);
    return () => {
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
  },
};

type Prefs = {
  locale: Locale;
  setLocale: (l: Locale) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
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

  const value = useMemo(() => ({ locale, setLocale, theme, setTheme: themeStore.set }), [locale, setLocale, theme]);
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
  return useMemo(() => ({ locale, t: MESSAGES[locale], fmt: formatter(locale), bodies: BODY_TEXT[locale] }), [locale]);
}
