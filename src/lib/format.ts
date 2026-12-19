/** French formatting helpers. Values are formatted for display only; calculations use raw numbers. */
const nf = (digits: number) => new Intl.NumberFormat("fr-FR", { maximumSignificantDigits: digits });

export function fmtNumber(v: number, digits = 4) {
  return nf(digits).format(v);
}

const SUP: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };

/** 5.9722e24 → "5,972 × 10²⁴" ; small/medium values stay plain. */
export function fmtSci(v: number, digits = 4) {
  if (v === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(v)));
  if (exp >= -2 && exp < 7) return fmtNumber(v, digits);
  const mant = v / 10 ** exp;
  return `${nf(digits).format(mant)} × 10${String(exp).replace(/./g, (c) => SUP[c] ?? c)}`;
}

/** Ratio displayed with 4 significant figures, e.g. 10,97 or 0,09113. */
export function fmtRatio(r: number) {
  return nf(4).format(r);
}

const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export const fmtDate = (t: number) => dateFmt.format(t);
export const fmtTime = (t: number) => timeFmt.format(t);
/** yyyy-mm-dd in UTC, for <input type="date">. */
export const isoDate = (t: number) => new Date(t).toISOString().slice(0, 10);

export function fmtDuration(hours: number) {
  const h = Math.abs(hours);
  if (h < 48) return `${fmtNumber(h, 3)} h`;
  return `${fmtNumber(h / 24, 3)} jours`;
}

export function fmtPeriod(days: number) {
  if (days < 1000) return `${fmtNumber(days, 4)} jours`;
  return `${fmtNumber(days / 365.25, 4)} ans`;
}
