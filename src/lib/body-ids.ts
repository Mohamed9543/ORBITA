/** Stable identifiers and units used by the API and the scene. */
export const BODY_IDS = ["sun", "mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune"] as const;
export type BodyId = (typeof BODY_IDS)[number];
export type PlanetId = Exclude<BodyId, "sun">;
export const PLANET_IDS = BODY_IDS.filter((id): id is PlanetId => id !== "sun");
export const isBodyId = (v: unknown): v is BodyId => typeof v === "string" && (BODY_IDS as readonly string[]).includes(v);
export const AU_KM = 149_597_870.7;
