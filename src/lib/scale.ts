/**
 * Visualization transforms. This is the ONLY place where scientific values are distorted for display.
 * Pipeline: Hermite interpolation in au (ephemeris.ts) → frame mapping → radial compression.
 */
import type { Body } from "./bodies";
import type { Vec3 } from "./ephemeris";

/** Scene units per sqrt(au): Mercury ≈ 6.2, Earth = 10, Neptune ≈ 54.8. */
export const DISTANCE_K = 10;

/**
 * Ecliptic J2000 (x toward the March equinox, z toward ecliptic north, right-handed) → three.js
 * (Y up, right-handed): three = (x, z, -y). Keeps orbits counter-clockwise seen from ecliptic north.
 */
export function eclipticToScene(p: Vec3, out: Vec3 = [0, 0, 0]): Vec3 {
  out[0] = p[0];
  out[1] = p[2];
  out[2] = -p[1];
  return out;
}

/**
 * Overview transform: true direction, distance compressed as K·sqrt(r_au).
 * Labelled "distances compressées (racine carrée)" in the interface.
 */
export function toOverview(p: Vec3, out: Vec3 = [0, 0, 0]): Vec3 {
  const r = Math.hypot(p[0], p[1], p[2]);
  const f = r > 0 ? (DISTANCE_K * Math.sqrt(r)) / r : 0;
  eclipticToScene(p, out);
  out[0] *= f;
  out[1] *= f;
  out[2] *= f;
  return out;
}

/** Display radius in the overview: enlarged, monotonic in the true radius ("tailles agrandies"). */
export function overviewRadius(body: Pick<Body, "id" | "radiusKm">): number {
  if (body.id === "sun") return 2.2;
  return 0.5 * (body.radiusKm / 6371) ** 0.45;
}
