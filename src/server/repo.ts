import "server-only";
import type Redis from "ioredis";
import { BODIES, BODY_BY_ID, PLANET_IDS, type BodyId, type PlanetId } from "@/lib/bodies";
import { DAY_MS, STEP_DAYS, type Sample } from "@/lib/ephemeris";
import { METRICS, type MetricId } from "@/lib/metrics";
import { fromHash, profileOf, toHash, type BodyProfile } from "@/lib/profile";
import { fetchVectors, LiveDisabled } from "./horizons";
import { FAVORITES_TTL_S, HORIZONS_CACHE_TTL_S, LOG_MAX, keys } from "./keys";
import { decodeSample, encodeSample, loadSnapshot, type Snapshot } from "./snapshot";

/** Every function receives a (traced) ioredis client; nothing here catches connection errors. */
type R = Redis;

export type Window = Record<PlanetId, Sample[]>;

// ───────────────────────── activity log & counters ─────────────────────────

/**
 * `detail` is a readable fallback (French, as before); `data` holds the structured facts the interface
 * uses to render the entry in the visitor's language (body ids, counts, windows).
 */
export type LogData = Record<string, string | number>;
export async function logEvent(r: R, type: string, detail: string, data?: LogData) {
  const entry = JSON.stringify({ at: new Date().toISOString(), type, detail, data });
  await r.multi().lpush(keys.log, entry).ltrim(keys.log, 0, LOG_MAX - 1).exec();
}

export const bump = (r: R, field: string, by = 1) => r.hincrby(keys.stats, field, by);

// ───────────────────────── seeding (snapshot → Redis) ─────────────────────────

/**
 * Loads the JPL snapshot and the NASA profiles into Redis unless this dataset version is already
 * there. A NX lock stops two requests/processes from seeding at once; `orbita:meta` is written
 * LAST, so a seed that crashes half-way is simply redone. Returns "seeding" when another seed holds
 * the lock (the caller then serves the in-process snapshot instead of waiting).
 */
export async function ensureSeeded(r: R, force = false): Promise<"ready" | "seeded" | "seeding"> {
  const snap = await loadSnapshot();
  if (!force && (await r.hget(keys.meta, "dataset_version")) === snap.retrievedAt) return "ready";
  const token = crypto.randomUUID();
  if ((await r.set(keys.seedLock, token, "EX", 60, "NX")) !== "OK") return "seeding";
  try {
    await seed(r, snap);
  } finally {
    // Release only our own lock (it may have expired and been taken by someone else).
    await r.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0",
      1,
      keys.seedLock,
      token,
    );
  }
  return "seeded";
}

async function seed(r: R, snap: Snapshot) {
  let total = 0;
  for (const id of PLANET_IDS) {
    const samples = snap.bodies[id].samples;
    const p = r.pipeline().del(keys.ephTmp(id));
    for (let i = 0; i < samples.length; i += 500) {
      const args: (string | number)[] = [];
      for (const s of samples.slice(i, i + 500)) args.push(s[0], encodeSample(s));
      p.zadd(keys.ephTmp(id), ...args);
    }
    // RENAME swaps the full index atomically: readers never see a half-filled sorted set.
    p.rename(keys.ephTmp(id), keys.eph(id));
    await p.exec();
    total += samples.length;
  }
  const p = r.pipeline();
  for (const body of BODIES) p.del(keys.body(body.id)).hset(keys.body(body.id), toHash(body));
  await p.exec();
  await r.hset(keys.meta, {
    source: snap.source,
    retrieved_at: snap.retrievedAt,
    range_start: snap.range.start,
    range_stop: snap.range.stop,
    frame: snap.frame,
    time_scale: snap.timeScale,
    units: `${snap.units.position}, ${snap.units.velocity}`,
    profiles_source: "NASA NSSDCA Planetary Fact Sheets (récupérées le 2026-12-19)",
    samples_total: String(total),
    seeded_at: new Date().toISOString(),
    dataset_version: snap.retrievedAt, // written last: marks the seed as complete
  });
  await logEvent(r, "seed", `${total} échantillons JPL + ${BODIES.length} profils chargés`, { samples: total, bodies: BODIES.length });
}

// ───────────────────────── ephemeris window (sorted sets) ─────────────────────────

/**
 * All samples of the 8 planets inside [from, to], plus the sample just before `from` and just after
 * `to` so that every instant of the window can be interpolated. One pipeline = one round trip:
 * 8 × (ZREVRANGEBYSCORE … LIMIT 0 1, ZRANGEBYSCORE from to, ZRANGEBYSCORE … LIMIT 0 1).
 */
export async function getWindow(r: R, from: number, to: number): Promise<Window> {
  const p = r.pipeline();
  for (const id of PLANET_IDS) {
    const k = keys.eph(id);
    p.zrevrangebyscore(k, `(${from}`, "-inf", "LIMIT", 0, 1);
    p.zrangebyscore(k, from, to);
    p.zrangebyscore(k, `(${to}`, "+inf", "LIMIT", 0, 1);
  }
  const res = (await p.exec()) ?? [];
  const out = {} as Window;
  PLANET_IDS.forEach((id, i) => {
    const [before, inside, after] = [0, 1, 2].map((j) => {
      const [err, members] = res[i * 3 + j];
      if (err) throw err;
      return members as string[];
    });
    out[id] = [...before, ...inside, ...after].map(decodeSample);
  });
  return out;
}

/** Same window computed from the in-process snapshot (used when Redis is unavailable). */
export async function getWindowFromSnapshot(from: number, to: number): Promise<Window> {
  const snap = await loadSnapshot();
  const out = {} as Window;
  for (const id of PLANET_IDS) {
    const s = snap.bodies[id].samples;
    const first = Math.max(0, s.findIndex((x) => x[0] >= from) - 1);
    let last = s.findIndex((x) => x[0] > to);
    if (last < 0) last = s.length - 1;
    out[id] = s.slice(first, last + 1);
  }
  return out;
}

// ───────────────────────── profiles (hashes) ─────────────────────────

export async function getProfiles(r: R): Promise<BodyProfile[]> {
  const p = r.pipeline();
  for (const b of BODIES) p.hgetall(keys.body(b.id));
  const res = (await p.exec()) ?? [];
  return BODIES.map((b, i) => {
    const [err, h] = res[i];
    if (err) throw err;
    return fromHash(b.id, h as Record<string, string>) ?? profileOf(b);
  });
}

export const getProfilesFromSnapshot = () => BODIES.map(profileOf);

export type Comparison = {
  metric: MetricId;
  unit: string;
  a: { id: BodyId; name: string; value: number | null };
  b: { id: BodyId; name: string; value: number | null };
};

/** HMGET only the two fields the comparison needs from each body's hash. */
export async function compare(r: R, a: BodyId, b: BodyId, metric: MetricId): Promise<Comparison> {
  const cacheKey = keys.compareCache(a, b, metric);
  const cached = await r.get(cacheKey);
  if (cached) {
    await r.hincrby(keys.stats, "compare_cache_hit", 1);
    return JSON.parse(cached) as Comparison;
  }
  const field = METRICS[metric].field;
  const [[ea, va], [eb, vb]] = ((await r
    .pipeline()
    .hmget(keys.body(a), "name", field)
    .hmget(keys.body(b), "name", field)
    .exec()) ?? []) as [Error | null, (string | null)[]][];
  if (ea || eb) throw ea ?? eb;
  const num = (v: string | null) => (v == null ? null : Number(v));
  const result = {
    metric,
    unit: METRICS[metric].unit,
    a: { id: a, name: va[0] ?? BODY_BY_ID[a].name, value: num(va[1]) },
    b: { id: b, name: vb[0] ?? BODY_BY_ID[b].name, value: num(vb[1]) },
  };
  await r.pipeline()
    .set(cacheKey, JSON.stringify(result), "EX", 900)
    .hincrby(keys.stats, "compare_cache_miss", 1)
    .exec();
  return result;
}

// ───────────────────────── favorites (sets) ─────────────────────────

export async function getFavorites(r: R, visitor: string): Promise<BodyId[]> {
  return (await r.smembers(keys.fav(visitor))) as BodyId[];
}

export async function setFavorite(r: R, visitor: string, body: BodyId, saved: boolean): Promise<BodyId[]> {
  const k = keys.fav(visitor);
  const p = r.multi();
  if (saved) p.sadd(k, body);
  else p.srem(k, body);
  // Sliding expiry: an abandoned anonymous list disappears after 90 days, no cleanup job needed.
  const res = await p.expire(k, FAVORITES_TTL_S).smembers(k).exec();
  return (res?.at(-1)?.[1] as BodyId[]) ?? [];
}

// ───────────────────────── live refresh from JPL (string cache + sorted set) ─────────────────────────

const GRID_ORIGIN = Date.UTC(1999, 8, 1); // first sample of the snapshot grid
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Deterministic refresh window: today ±30 days, snapped to the body's snapshot grid. */
export function refreshWindow(body: PlanetId, now = Date.now()) {
  const step = STEP_DAYS[body] * DAY_MS;
  const start = GRID_ORIGIN + Math.floor((now - 30 * DAY_MS - GRID_ORIGIN) / step) * step;
  const stop = GRID_ORIGIN + Math.ceil((now + 30 * DAY_MS - GRID_ORIGIN) / step) * step;
  return { start: isoDay(start), stop: isoDay(stop), stepDays: STEP_DAYS[body], from: start, to: stop };
}

export type RefreshResult = { body: PlanetId; cached: boolean; ttl: number; samples: number; key: string; window: string };

/**
 * Cache-aside: GET the cached JPL response; on a miss, call Horizons, SET it with a 24 h TTL
 * (one request per body per day at most — polite to JPL), then replace the matching samples of the
 * sorted set inside MULTI (ZREMRANGEBYSCORE + ZADD) so a time never holds two different samples.
 */
export async function refreshFromHorizons(r: R, body: PlanetId, allowFetch = true): Promise<RefreshResult> {
  const w = refreshWindow(body);
  const cacheKey = keys.horizonsCache(body, w.start, w.stop, w.stepDays);
  const cached = await r.get(cacheKey);
  if (cached) {
    await bump(r, "cache_hit");
    await logEvent(r, "cache_hit", `${BODY_BY_ID[body].name} — réponse JPL servie depuis Redis`, { body });
    return { body, cached: true, ttl: await r.ttl(cacheKey), samples: (JSON.parse(cached) as Sample[]).length, key: cacheKey, window: `${w.start} → ${w.stop}` };
  }
  await bump(r, "cache_miss");
  if (!allowFetch) throw new LiveDisabled();
  const samples = await fetchVectors(BODY_BY_ID[body].horizonsId, w.start, w.stop, w.stepDays);
  const members: (string | number)[] = [];
  for (const s of samples) members.push(s[0], encodeSample(s));
  await r
    .multi()
    .set(cacheKey, JSON.stringify(samples), "EX", HORIZONS_CACHE_TTL_S)
    .zremrangebyscore(keys.eph(body), samples[0][0], samples.at(-1)![0])
    .zadd(keys.eph(body), ...members)
    .hset(keys.meta, `refreshed_${body}`, new Date().toISOString())
    .exec();
  await bump(r, "refresh_ok");
  await logEvent(r, "refresh", `${BODY_BY_ID[body].name} — ${samples.length} échantillons JPL mis à jour (${w.start} → ${w.stop})`, {
    body,
    samples: samples.length,
    window: `${w.start} → ${w.stop}`,
  });
  return { body, cached: false, ttl: HORIZONS_CACHE_TTL_S, samples: samples.length, key: cacheKey, window: `${w.start} → ${w.stop}` };
}

// ───────────────────────── inspector ─────────────────────────

export type KeyInfo = { key: string; type: string; ttl: number; size: number };

export async function inspect(r: R) {
  const t0 = performance.now();
  await r.ping();
  const pingMs = performance.now() - t0;
  const found: string[] = [];
  let cursor = "0";
  do {
    const [next, batch] = await r.scan(cursor, "MATCH", "orbita:*", "COUNT", 100);
    cursor = next;
    found.push(...batch);
  } while (cursor !== "0" && found.length < 500);
  found.sort();
  const p = r.pipeline();
  for (const k of found) p.type(k).ttl(k);
  const meta = ((await p.exec()) ?? []).map(([, v]) => v);
  const sizes = r.pipeline();
  found.forEach((k, i) => {
    const t = meta[i * 2] as string;
    if (t === "zset") sizes.zcard(k);
    else if (t === "hash") sizes.hlen(k);
    else if (t === "set") sizes.scard(k);
    else if (t === "list") sizes.llen(k);
    else sizes.strlen(k);
  });
  const sz = ((await sizes.exec()) ?? []).map(([, v]) => Number(v));
  const keyInfo: KeyInfo[] = found.map((key, i) => ({ key, type: meta[i * 2] as string, ttl: meta[i * 2 + 1] as number, size: sz[i] }));
  const [stats, log, metaHash, memory] = await Promise.all([
    r.hgetall(keys.stats),
    r.lrange(keys.log, 0, 19),
    r.hgetall(keys.meta),
    r.info("memory"),
  ]);
  return {
    pingMs,
    keys: keyInfo,
    stats,
    log: log.map((l) => JSON.parse(l) as { at: string; type: string; detail: string; data?: LogData }),
    meta: metaHash,
    memory: /used_memory_human:(\S+)/.exec(memory)?.[1] ?? "?",
  };
}
