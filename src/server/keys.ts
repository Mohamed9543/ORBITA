/** Redis key conventions. Every key starts with `orbita:`; ids are whitelisted before use. */
import type { BodyId, PlanetId } from "@/lib/bodies";

export const keys = {
  /** Sorted set — ephemeris samples, score = sample time (epoch ms UTC). */
  eph: (b: PlanetId) => `orbita:eph:${b}`,
  ephTmp: (b: PlanetId) => `orbita:eph:${b}:tmp`,
  /** Hash — scientific profile of a body. */
  body: (b: BodyId) => `orbita:body:${b}`,
  /** Set — bodies saved by one visitor (anonymous UUID from the `orbita_vid` cookie). */
  fav: (visitorId: string) => `orbita:fav:${visitorId}`,
  /** Sorted set — saved comparisons, ordered by the time they were saved. */
  comparisons: (visitorId: string) => `orbita:comparisons:${visitorId}`,
  /** Sorted set — recently explored bodies, ordered by last selection. */
  recent: (visitorId: string) => `orbita:recent:${visitorId}`,
  /** String with TTL — normalized JSON of one live JPL Horizons response. */
  horizonsCache: (b: PlanetId, start: string, stop: string, stepDays: number) =>
    `orbita:cache:horizons:${b}:${start}:${stop}:${stepDays}d`,
  /** String with short TTL — repeated comparison results, keyed by metric and pair. */
  compareCache: (a: BodyId, b: BodyId, metric: string) => `orbita:cache:compare:${a}:${b}:${metric}`,
  /** Hash — dataset provenance (source, retrieval date, frame, units, version). */
  meta: "orbita:meta",
  /** Hash — counters (HINCRBY): API calls, cache hits/misses, refreshes. */
  stats: "orbita:stats",
  /** List (capped at 100) — activity log shown in the Redis panel. */
  log: "orbita:log",
  /** String NX EX — prevents two processes from seeding at the same time. */
  seedLock: "orbita:lock:seed",
} as const;

export const FAVORITES_TTL_S = 90 * 24 * 3600;
export const HORIZONS_CACHE_TTL_S = 24 * 3600;
export const LOG_MAX = 100;
