import "server-only";
import Redis from "ioredis";

/**
 * One shared connection per server process (cached on globalThis so dev hot-reload does not
 * open a new socket on every edit). Configured to FAIL FAST: with the offline queue disabled a
 * command sent while Redis is down rejects immediately, so API routes can fall back to the local
 * snapshot instead of hanging.
 */
const g = globalThis as unknown as { orbitaRedis?: Redis };

function create() {
  const url = process.env.REDIS_URL ?? "redis://localhost:6380";
  const client = new Redis(url, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 1500,
    commandTimeout: 2000,
    retryStrategy: (times) => Math.min(times * 500, 3000),
  });
  let last = 0;
  client.on("error", (err: NodeJS.ErrnoException) => {
    if (Date.now() - last < 15_000) return; // throttle: a stopped Redis would log on every retry
    last = Date.now();
    console.error(`[redis] ${err.code ?? ""} ${err.message} (${url})`);
  });
  return client;
}

export const redis = g.orbitaRedis ?? create();
if (process.env.NODE_ENV !== "production") g.orbitaRedis = redis;

export class RedisUnavailable extends Error {
  constructor() {
    super("Redis indisponible");
  }
}

/** Resolves when the connection is usable, otherwise throws RedisUnavailable quickly. */
export async function ready(): Promise<Redis> {
  if (redis.status === "wait") await redis.connect().catch(() => {});
  if (redis.status !== "ready") throw new RedisUnavailable();
  return redis;
}

export const isRedisDown = (err: unknown) =>
  err instanceof RedisUnavailable ||
  (err instanceof Error && /ECONNREFUSED|ETIMEDOUT|Connection is closed|Stream isn't writeable|Command timed out|max retries/i.test(err.message));
