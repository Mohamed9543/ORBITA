import type { Locale } from "./config";
import { en, type Messages } from "./messages/en";
import { fr } from "./messages/fr";

export const MESSAGES: Record<Locale, Messages> = { en, fr };
export type { Messages };
export { type BodyText } from "./bodies";
export { matchesBody } from "./body-search";
export { formatter, type Formatter } from "./format";
export * from "./config";
