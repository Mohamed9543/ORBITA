import "server-only";
import { NextResponse } from "next/server";
import type Redis from "ioredis";
import { isRedisDown, ready } from "./redis";
import { ensureSeeded, bump } from "./repo";
import { newTrace, traced, type Trace } from "./trace";

export type Source = "redis" | "snapshot";

/** Uniform error body: { error: code, message: English text }. */
export const fail = (status: number, error: string, message: string, extra: object = {}) =>
  NextResponse.json({ error, message, ...extra }, { status });

type Envelope = { redis: "up" | "down"; source: Source; redisMs: number; commands: string[] };

/**
 * Runs `fn` against Redis (seeding it first if needed) and wraps the result with
 * { redis, source, redisMs, commands }. Application reads require Redis. The previous
 * snapshot fallback remains in comments at the call sites and below.
 */
export async function withRedis<T>(
  fn: (r: Redis, trace: Trace) => Promise<T>,
  // Previous argument: fallback?: () => Promise<T>,
  opts: { seed?: boolean; quiet?: boolean } = { seed: true },
): Promise<{ data: T } & Envelope> {
  const trace = newTrace(opts.quiet);
  try {
    const r = traced(await ready(), trace);
    if (opts.seed !== false && (await ensureSeeded(r)) === "seeding") {
      // Previous fallback: return { data: await fallback(), redis: "up", source: "snapshot", redisMs: 0, commands: trace.commands };
      throw new Error("seeding");
    }
    const data = await fn(r, trace);
    if (!opts.quiet) await bump(r, "api_calls");
    return { data, redis: "up", source: "redis", redisMs: performance.now() - trace.startedAt, commands: trace.commands };
  } catch (err) {
    // Previous fallback: if (isRedisDown(err) && fallback) return { data: await fallback(), redis: "down", source: "snapshot", redisMs: 0, commands: [] };
    throw err;
  }
}

/** Maps a thrown error to a response: Redis down → 503, anything else → 500 (logged). */
export function errorResponse(err: unknown) {
  if (err instanceof Error && err.message === "seeding") return fail(503, "seeding", "Redis is loading the dataset. Retry shortly.");
  if (isRedisDown(err)) return fail(503, "redis_down", "Redis is unavailable. Start it with `docker compose up -d redis`.", { redis: "down" });
  console.error(err);
  return fail(500, "internal", "Internal server error.");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const VISITOR_COOKIE = "orbita_vid";

/** The visitor id goes into a Redis key name: only a well-formed UUID v4 is accepted. */
export const validVisitor = (v: string | undefined) => (v && UUID.test(v) ? v : null);

/** Same-origin check for state-changing requests (cookie-authenticated, no CSRF token). */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  return !origin || origin === new URL(req.url).origin;
}
