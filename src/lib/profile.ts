/**
 * Scientific profile as stored in the Redis hash `orbita:body:{id}` and returned by the API.
 * The seed supplies initial values; runtime profiles and translations are read from Redis.
 */
import type { Body, BodyId } from "./bodies";
import { BODY_TEXT, type BodyText } from "@/i18n/bodies";
import type { Locale } from "@/i18n/config";

export type BodyProfile = Omit<Body, "texture" | "tint"> & { localized: Record<Locale, BodyText> };
export const PROFILE_SCHEMA = "3";
const LOCALES = ["en", "fr"] as const;
const TEXT_KEYS = ["name", "classification", "description", "atmosphere", "temperatureNote", "gravityNote", "rotationNote", "subject", "of"] as const;

/** Initial translation fields for import into the body hash. */
export function localizedHash(id: BodyId): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const locale of LOCALES) for (const key of TEXT_KEYS) {
    const value = BODY_TEXT[locale][id][key];
    if (value != null) fields[`text_${locale}_${fieldName(key)}`] = value;
  }
  return fields;
}

const NUMERIC = [
  "radiusKm",
  "massKg",
  "gravityMs2",
  "escapeVelocityKms",
  "densityKgM3",
  "rotationHours",
  "orbitalPeriodDays",
  "semimajorAxisKm",
  "eccentricity",
  "inclinationDeg",
  "obliquityDeg",
  "meanTemperatureC",
  "moons",
] as const;

const TEXT = [
  "name",
  "classification",
  "horizonsId",
  "gravityNote",
  "rotationNote",
  "temperatureNote",
  "atmosphere",
  "description",
  "sourceUrl",
  "sourceUpdated",
] as const;

/** Hash field names in snake_case, e.g. radiusKm → radius_km. */
export const fieldName = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Body → flat hash. Absent values (null/undefined) are simply not written: HGET returns nil. */
export function toHash(body: Body): Record<string, string> {
  const h: Record<string, string> = localizedHash(body.id);
  for (const k of [...NUMERIC, ...TEXT]) {
    const v = body[k];
    if (v != null) h[fieldName(k)] = String(v);
  }
  return h;
}

/** Flat hash → profile. Returns null when the hash is empty or misses a required field. */
export function fromHash(id: BodyId, h: Record<string, string>): BodyProfile | null {
  if (!h || !h.name || !h.radius_km) return null;
  const requiredNumbers = ["radiusKm", "massKg", "gravityMs2", "escapeVelocityKms", "densityKgM3", "rotationHours", "meanTemperatureC"];
  if (requiredNumbers.some((key) => !h[fieldName(key)] || !Number.isFinite(Number(h[fieldName(key)])))) return null;
  const localized = {} as Record<Locale, BodyText>;
  for (const locale of LOCALES) {
    const text = Object.fromEntries(TEXT_KEYS.flatMap((key) => {
      const value = h[`text_${locale}_${fieldName(key)}`];
      return value == null ? [] : [[key, value]];
    })) as BodyText;
    if (!text.name || !text.classification || !text.description || !text.atmosphere || !text.temperatureNote || !text.subject || !text.of) return null;
    localized[locale] = text;
  }
  const num = (k: string) => (h[fieldName(k)] != null ? Number(h[fieldName(k)]) : null);
  const txt = (k: string) => h[fieldName(k)] ?? undefined;
  return {
    id,
    localized,
    name: h.name,
    classification: h.classification ?? "",
    horizonsId: h.horizons_id ?? "",
    radiusKm: num("radiusKm")!,
    massKg: num("massKg")!,
    gravityMs2: num("gravityMs2")!,
    gravityNote: txt("gravityNote"),
    escapeVelocityKms: num("escapeVelocityKms")!,
    densityKgM3: num("densityKgM3")!,
    rotationHours: num("rotationHours")!,
    rotationNote: txt("rotationNote"),
    orbitalPeriodDays: num("orbitalPeriodDays"),
    semimajorAxisKm: num("semimajorAxisKm"),
    eccentricity: num("eccentricity"),
    inclinationDeg: num("inclinationDeg"),
    obliquityDeg: num("obliquityDeg"),
    meanTemperatureC: num("meanTemperatureC")!,
    temperatureNote: h.temperature_note ?? "",
    moons: num("moons"),
    atmosphere: h.atmosphere ?? "",
    description: h.description ?? "",
    sourceUrl: h.source_url ?? "",
    sourceUpdated: h.source_updated ?? "",
  };
}

export function profileOf(body: Body): BodyProfile {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { texture, tint, ...profile } = body;
  return { ...profile, localized: { en: BODY_TEXT.en[body.id], fr: BODY_TEXT.fr[body.id] } };
}
