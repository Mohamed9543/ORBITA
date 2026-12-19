/**
 * Scientific profile as stored in the Redis hash `orbita:body:{id}` and returned by the API.
 * src/lib/bodies.ts is only the seed source; at runtime profiles are read from Redis
 * (or from the same seed when Redis is down, flagged `source: "snapshot"`).
 */
import type { Body, BodyId } from "./bodies";

export type BodyProfile = Omit<Body, "texture" | "tint">;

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
  const h: Record<string, string> = {};
  for (const k of [...NUMERIC, ...TEXT]) {
    const v = body[k];
    if (v != null) h[fieldName(k)] = String(v);
  }
  return h;
}

/** Flat hash → profile. Returns null when the hash is empty or misses a required field. */
export function fromHash(id: BodyId, h: Record<string, string>): BodyProfile | null {
  if (!h || !h.name || !h.radius_km) return null;
  const num = (k: string) => (h[fieldName(k)] != null ? Number(h[fieldName(k)]) : null);
  const txt = (k: string) => h[fieldName(k)] ?? undefined;
  return {
    id,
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
  return profile;
}
