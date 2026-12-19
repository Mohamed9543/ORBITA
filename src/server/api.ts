import "server-only";
import { NextResponse } from "next/server";
import type Redis from "ioredis";
import { isRedisDown, ready } from "./redis";
import { ensureSeeded, bump } from "./repo";
import { newTrace, traced, type Trace } from "./trace";

export type Source = "redis" | "snapshot";

/** Uniform error body: { error: code, message: French text }. */
export const fail = (status: number, error: string, message: string, extra: object = {}) =>
  NextResponse.json({ error, message, ...extra }, { status });

type Envelope = { redis: "up" | "down"; source: Source; redisMs: number; commands: string[] };

/**
 * Runs `fn` against Redis (seeding it first if needed) and wraps the result with
 * { redis, source, redisMs, commands }. When Redis is down or still being seeded and a
 * `fallback` exists, the snapshot answer is returned with source "snapshot".
 */
export async function withRedis<T>(
  fn: (r: Redis, trace: Trace) => Promise<T>,
  fallback?: () => Promise<T>,
  opts: { seed?: boolean; quiet?: boolean } = { seed: true },
): Promise<{ data: T } & Envelope> {
  const trace = newTrace(opts.quiet);
  try {
    const r = traced(await ready(), trace);
    if (opts.seed !== false && (await ensureSeeded(r)) === "seeding") {
      if (!fallback) throw new Error("seeding");
      return { data: await fallback(), redis: "up", source: "snapshot", redisMs: 0, commands: trace.commands };
    }
    const data = await fn(r, trace);
    if (!opts.quiet) await bump(r, "api_calls");
    return { data, redis: "up", source: "redis", redisMs: performance.now() - trace.startedAt, commands: trace.commands };
  } catch (err) {
    if (!isRedisDown(err) || !fallback) throw err;
    return { data: await fallback(), redis: "down", source: "snapshot", redisMs: 0, commands: [] };
  }
}

/** Maps a thrown error to a response: Redis down → 503, anything else → 500 (logged). */
export function errorResponse(err: unknown) {
  if (isRedisDown(err)) return fail(503, "redis_down", "Redis est indisponible : lancez `docker compose up -d redis`.", { redis: "down" });
  console.error(err);
  return fail(500, "internal", "Erreur interne du serveur.");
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
