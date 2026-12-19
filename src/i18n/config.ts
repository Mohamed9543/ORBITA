/** Supported interface languages. English is the default for a new visitor. */
export const LOCALES = ["en", "fr"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Cookie read by the root layout, so the first HTML is already in the right language. */
export const LANG_COOKIE = "orbita-lang";
/** localStorage key read by the inline theme script before first paint. */
export const THEME_KEY = "orbita-theme";

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

/** BCP 47 tags used by Intl. en-GB keeps "19 December 2026", unambiguous for a scientific audience. */
export const INTL_TAG: Record<Locale, string> = { en: "en-GB", fr: "fr-FR" };
