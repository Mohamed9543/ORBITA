import type { Locale } from "./config";
import { en, type Messages } from "./messages/en";
import { fr } from "./messages/fr";

export const MESSAGES: Record<Locale, Messages> = { en, fr };
export type { Messages };
export { BODY_TEXT, matchesBody, type BodyText } from "./bodies";
export { formatter, type Formatter } from "./format";
export * from "./config";
