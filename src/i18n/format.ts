import { INTL_TAG, type Locale } from "./config";

/** Display-only formatting. Calculations always use the raw numbers. */
const SUP: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };

const UNITS = {
  en: { day: "days", year: "years", h: "h", sDays: "d", min: "min" },
  fr: { day: "jours", year: "ans", h: "h", sDays: "j", min: "min" },
} as const;

const cache = new Map<Locale, Formatter>();

export type Formatter = ReturnType<typeof build>;

export function formatter(locale: Locale): Formatter {
  let f = cache.get(locale);
  if (!f) cache.set(locale, (f = build(locale)));
  return f;
}

function build(locale: Locale) {
  const tag = INTL_TAG[locale];
  const u = UNITS[locale];
  const nfs = new Map<number, Intl.NumberFormat>();
  const nf = (digits: number) => {
    let n = nfs.get(digits);
    if (!n) nfs.set(digits, (n = new Intl.NumberFormat(tag, { maximumSignificantDigits: digits })));
    return n;
  };
  const num = (v: number, digits = 4) => nf(digits).format(v);
  const dateFmt = new Intl.DateTimeFormat(tag, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const timeFmt = new Intl.DateTimeFormat(tag, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
  const stampFmt = new Intl.DateTimeFormat(tag, { dateStyle: "short", timeStyle: "medium", timeZone: "UTC" });
  const isoDay = new Intl.DateTimeFormat(tag, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return {
    locale,
    num,
    /** 5.9722e24 → "5.972 × 10²⁴"; medium values stay plain. */
    sci(v: number, digits = 4) {
      if (v === 0) return "0";
      const exp = Math.floor(Math.log10(Math.abs(v)));
      if (exp >= -2 && exp < 7) return num(v, digits);
      return `${num(v / 10 ** exp, digits)} × 10${String(exp).replace(/./g, (c) => SUP[c] ?? c)}`;
    },
    /** 4 significant figures: 10.97 · 10,97 */
    ratio: (r: number) => num(r, 4),
    date: (t: number) => dateFmt.format(t),
    time: (t: number) => timeFmt.format(t),
    stamp: (t: number | string) => stampFmt.format(new Date(t)),
    /** "2025-11-04" (source update date) → "4 November 2025" */
    day: (iso: string) => {
      const t = Date.parse(`${iso}T00:00:00Z`);
      return Number.isFinite(t) ? isoDay.format(t) : iso;
    },
    duration(hours: number) {
      const h = Math.abs(hours);
      return h < 48 ? `${num(h, 3)} ${u.h}` : `${num(h / 24, 3)} ${u.day}`;
    },
    period(days: number) {
      return days < 1000 ? `${num(days, 4)} ${u.day}` : `${num(days / 365.25, 4)} ${u.year}`;
    },
    ttl(s: number) {
      if (s >= 86400) return `${num(s / 86400, 3)} ${u.sDays}`;
      if (s >= 3600) return `${num(s / 3600, 3)} ${u.h}`;
      return `${s} s`;
    },
    minutes: (m: number) => `${num(m, 3)} ${u.min}`,
  };
}
