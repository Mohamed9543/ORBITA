import type { BodyText } from "./bodies";
import type { Locale } from "./config";

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Search the names and classification stored in Redis in either language. */
export function matchesBody(text: Record<Locale, BodyText>, query: string, locale: Locale) {
  const q = norm(query.trim());
  return !q || [text.en.name, text.fr.name, text[locale].classification].some((s) => norm(s).includes(q));
}
