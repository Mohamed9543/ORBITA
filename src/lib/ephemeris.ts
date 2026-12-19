/**
 * Ephemeris maths shared by the server and the browser. Pure functions, no I/O.
 *
 * Units: positions in au, velocities in au/day, time in Unix epoch milliseconds (UTC).
 * Frame: heliocentric, ecliptic and mean equinox of J2000.0 (JPL Horizons, CENTER=500@10).
 */
import type { PlanetId } from "./bodies";

/** [t_ms, x, y, z, vx, vy, vz] — the exact layout of the JPL snapshot and of the Redis members. */
export type Sample = [number, number, number, number, number, number, number];
export type Vec3 = [number, number, number];

export const DAY_MS = 86_400_000;

/** Public time range served by ORBITA (the snapshot is padded by one step on each side). */
export const RANGE_START = Date.UTC(2000, 0, 1);
export const RANGE_END = Date.UTC(2040, 11, 31, 23, 59, 59);
export const clampToRange = (t: number) => Math.min(RANGE_END, Math.max(RANGE_START, t));

/** Sampling step of the snapshot, per planet (days). */
export const STEP_DAYS: Record<PlanetId, number> = {
  mercury: 2,
  venus: 4,
  earth: 4,
  mars: 8,
  jupiter: 30,
  saturn: 60,
  uranus: 90,
  neptune: 90,
};

/** Index of the last sample with time <= t, or -1. `samples` is sorted by time. */
export function bracket(samples: Sample[], t: number): number {
  let lo = 0;
  let hi = samples.length - 1;
  if (hi < 0 || t < samples[0][0]) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid][0] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Cubic Hermite interpolation between the two JPL state vectors that bracket `t`.
 * Uses both positions and velocities, so the curve matches the true trajectory's tangent at
 * every sample. Returns null when `t` is not bracketed: positions are never extrapolated.
 */
export function interpolate(samples: Sample[], t: number, out: Vec3 = [0, 0, 0]): Vec3 | null {
  const i = bracket(samples, t);
  if (i < 0) return null;
  const a = samples[i];
  if (a[0] === t) {
    out[0] = a[1];
    out[1] = a[2];
    out[2] = a[3];
    return out;
  }
  const b = samples[i + 1];
  if (!b) return null;
  const hDays = (b[0] - a[0]) / DAY_MS; // tangents are au/day, so scale them by h in days
  const s = (t - a[0]) / (b[0] - a[0]);
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  for (let k = 0; k < 3; k++) {
    out[k] = h00 * a[1 + k] + h10 * hDays * a[4 + k] + h01 * b[1 + k] + h11 * hDays * b[4 + k];
  }
  return out;
}

/** Gaussian gravitational constant squared: GM_sun in au^3/day^2. */
export const GM_SUN = 0.01720209895 ** 2;
const SUN_MASS_KG = 1.9884e30;

/**
 * Osculating Kepler ellipse of a planet from one JPL state vector (two-body approximation,
 * mu = GM_sun * (1 + m/M_sun)). Returns `n` points in au. Used only to draw orbit paths: the
 * planet's own position always comes from the interpolated JPL samples.
 */
export function osculatingOrbit(sample: Sample, planetMassKg: number, n = 256): Vec3[] {
  const mu = GM_SUN * (1 + planetMassKg / SUN_MASS_KG);
  const r: Vec3 = [sample[1], sample[2], sample[3]];
  const v: Vec3 = [sample[4], sample[5], sample[6]];
  const rn = Math.hypot(...r);
  const v2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
  const h = cross(r, v);
  const vxh = cross(v, h);
  const e: Vec3 = [vxh[0] / mu - r[0] / rn, vxh[1] / mu - r[1] / rn, vxh[2] / mu - r[2] / rn];
  const ecc = Math.hypot(...e);
  const a = 1 / (2 / rn - v2 / mu);
  const hn = Math.hypot(...h);
  const hHat: Vec3 = [h[0] / hn, h[1] / hn, h[2] / hn];
  // Periapsis direction; for a near-circular orbit any in-plane direction works.
  const p: Vec3 = ecc > 1e-9 ? [e[0] / ecc, e[1] / ecc, e[2] / ecc] : [r[0] / rn, r[1] / rn, r[2] / rn];
  const q = cross(hHat, p);
  const b = a * Math.sqrt(1 - ecc * ecc);
  const pts: Vec3[] = [];
  for (let k = 0; k <= n; k++) {
    const E = (2 * Math.PI * k) / n;
    const x = a * (Math.cos(E) - ecc);
    const y = b * Math.sin(E);
    pts.push([x * p[0] + y * q[0], x * p[1] + y * q[1], x * p[2] + y * q[2]]);
  }
  return pts;
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
