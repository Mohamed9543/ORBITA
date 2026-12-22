"use client";
import { PLANET_IDS, type PlanetId } from "@/lib/body-ids";
import { DAY_MS, RANGE_END, RANGE_START, interpolate, type Sample, type Vec3 } from "@/lib/ephemeris";

/**
 * Holds the JPL samples currently loaded in the browser (a window of a few years) and asks
 * /api/ephemeris — i.e. Redis ZRANGEBYSCORE — for the next window before playback reaches the edge.
 * Samples live outside React state: the 3D scene reads them every frame.
 */
export type EphemerisStatus = {
  loading: boolean;
  error: string | null;
  source: "redis" | "snapshot" | null;
  redis: "up" | "down" | null;
  redisMs: number;
  commands: string[];
  requests: number;
};

const HALF_WINDOW = 2 * 365.25 * DAY_MS;

class EphemerisClient {
  private samples: Record<PlanetId, Sample[]> | null = null;
  private from = 0;
  private to = 0;
  private inflight: Promise<void> | null = null;
  private controller: AbortController | null = null;
  private generation = 0;
  private listeners = new Set<() => void>();
  status: EphemerisStatus = { loading: false, error: null, source: null, redis: null, redisMs: 0, commands: [], requests: 0 };

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getStatus = () => this.status;
  private setStatus(patch: Partial<EphemerisStatus>) {
    this.status = { ...this.status, ...patch };
    this.listeners.forEach((l) => l());
  }

  /** Discard previously loaded data when Redis is unavailable. */
  clear() {
    this.generation++;
    this.controller?.abort();
    this.controller = null;
    this.inflight = null;
    this.samples = null;
    this.from = 0;
    this.to = 0;
    if (this.status.source !== null || this.status.loading) {
      this.setStatus({ loading: false, source: null, redis: "down", redisMs: 0, commands: [] });
    }
  }

  covers(t: number) {
    return this.samples !== null && t >= this.from && t <= this.to;
  }

  /** Edge of the loaded data in the playback direction. */
  edge(dir: 1 | -1) {
    return dir > 0 ? this.to : this.from;
  }

  /**
   * Makes sure `t` is covered; prefetches the neighbouring window when the playhead is within
   * `margin` ms of the edge in direction `dir`.
   */
  ensure(t: number, dir: 1 | -1 = 1, margin = 180 * DAY_MS) {
    if (this.inflight) return this.inflight;
    if (!this.covers(t)) return this.load(t - HALF_WINDOW, t + HALF_WINDOW, false);
    if (dir > 0 && this.to < RANGE_END && this.to - t < margin) return this.load(this.to - DAY_MS, this.to + 2 * HALF_WINDOW, true);
    if (dir < 0 && this.from > RANGE_START && t - this.from < margin) return this.load(this.from - 2 * HALF_WINDOW, this.from + DAY_MS, true);
    return Promise.resolve();
  }

  private load(from: number, to: number, merge: boolean) {
    from = Math.max(RANGE_START, from);
    to = Math.min(RANGE_END, to);
    this.setStatus({ loading: true });
    const url = `/api/ephemeris?from=${new Date(from).toISOString()}&to=${new Date(to).toISOString()}`;
    const generation = this.generation;
    this.controller = new AbortController();
    this.inflight = fetch(url, { signal: this.controller.signal, cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (generation !== this.generation) return;
        if (!res.ok || json.source !== "redis") throw new Error(json.message ?? `HTTP ${res.status}`);
        const data = json.data as Record<PlanetId, Sample[]>;
        if (merge && this.samples) {
          for (const id of PLANET_IDS) this.samples[id] = mergeSamples(this.samples[id], data[id]);
          this.from = Math.min(this.from, json.from);
          this.to = Math.max(this.to, json.to);
        } else {
          this.samples = data;
          this.from = json.from;
          this.to = json.to;
        }
        this.setStatus({
          loading: false,
          error: null,
          source: json.source,
          redis: json.redis,
          redisMs: json.redisMs,
          commands: json.commands,
          requests: this.status.requests + 1,
        });
      })
      .catch((err: Error) => {
        if (generation !== this.generation) return;
        this.clear();
        this.setStatus({ loading: false, error: err.message, redis: "down" });
      })
      .finally(() => {
        if (generation === this.generation) {
          this.inflight = null;
          this.controller = null;
        }
      });
    return this.inflight;
  }

  /** Interpolated heliocentric position (au) of a planet at time t, or null if not loaded. */
  position(id: PlanetId, t: number, out?: Vec3) {
    const s = this.samples?.[id];
    return s ? interpolate(s, t, out) : null;
  }

  /** The JPL state vector closest before `t` (used to draw the osculating orbit). */
  stateAt(id: PlanetId, t: number): Sample | null {
    const s = this.samples?.[id];
    if (!s?.length) return null;
    let best = s[0];
    for (const x of s) {
      if (x[0] > t) break;
      best = x;
    }
    return best;
  }
}

function mergeSamples(a: Sample[], b: Sample[]) {
  const byT = new Map<number, Sample>();
  for (const s of a) byT.set(s[0], s);
  for (const s of b) byT.set(s[0], s);
  return [...byT.values()].sort((x, y) => x[0] - y[0]);
}

export const ephemeris = new EphemerisClient();
