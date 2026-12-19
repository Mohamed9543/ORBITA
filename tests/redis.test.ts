import Redis from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { keys } from "@/server/keys";
import { compare, ensureSeeded, getFavorites, getProfiles, getWindow, setFavorite } from "@/server/repo";
import { loadSnapshot } from "@/server/snapshot";

// Integration tests on a throwaway database (db 15) of the local Redis; skipped if Redis is down.
const r = new Redis(process.env.REDIS_TEST_URL ?? "redis://localhost:6380/15", { lazyConnect: true, maxRetriesPerRequest: 1 });
const up = await r.connect().then(() => true, () => false);

describe.skipIf(!up)("Redis repository (db 15)", () => {
  beforeAll(async () => {
    await r.flushdb();
    expect(await ensureSeeded(r)).toBe("seeded");
  });
  afterAll(async () => {
    await r.flushdb();
    r.disconnect();
  });

  it("stores every JPL sample in a sorted set scored by time", async () => {
    const snap = await loadSnapshot();
    expect(await r.zcard(keys.eph("mars"))).toBe(snap.bodies.mars.samples.length);
    expect(await r.type(keys.eph("mars"))).toBe("zset");
    expect(await ensureSeeded(r)).toBe("ready"); // same dataset version: no reseed
  });

  it("returns a time window plus one bracketing sample on each side", async () => {
    const from = Date.UTC(2026, 0, 1);
    const to = Date.UTC(2026, 1, 1);
    const w = await getWindow(r, from, to);
    const mars = w.mars;
    expect(mars[0][0]).toBeLessThan(from);
    expect(mars.at(-1)![0]).toBeGreaterThan(to);
    expect(mars.every((s, i) => i === 0 || s[0] > mars[i - 1][0])).toBe(true);
  });

  it("reads profiles from hashes and compares one field with HMGET", async () => {
    expect(await r.type(keys.body("jupiter"))).toBe("hash");
    const profiles = await getProfiles(r);
    expect(profiles.find((p) => p.id === "earth")?.radiusKm).toBe(6371);
    const c = await compare(r, "earth", "jupiter", "radius");
    expect(c.b.value! / c.a.value!).toBeCloseTo(10.973, 3);
  });

  it("keeps favourites in a set with a sliding 90-day expiry", async () => {
    const v = "00000000-0000-4000-8000-000000000000";
    await setFavorite(r, v, "saturn", true);
    await setFavorite(r, v, "mars", true);
    await setFavorite(r, v, "mars", false);
    expect(await getFavorites(r, v)).toEqual(["saturn"]);
    expect(await r.ttl(keys.fav(v))).toBeGreaterThan(89 * 86400);
  });
});
