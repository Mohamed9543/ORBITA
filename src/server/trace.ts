import "server-only";
import type { ChainableCommander } from "ioredis";
import type Redis from "ioredis";

/**
 * Records the Redis commands an API request sends, so the interface can show them
 * ("commandes Redis de cette requête"). Kept in memory only: logging the log into Redis
 * would record itself.
 */
/** `quiet` traces (the Redis panel's own polling) stay out of the shared "recent commands" ring. */
export type Trace = { commands: string[]; startedAt: number; quiet?: boolean };
export const newTrace = (quiet = false): Trace => ({ commands: [], startedAt: performance.now(), quiet });

const g = globalThis as unknown as { orbitaRecent?: { at: string; cmd: string }[] };
const recent = (g.orbitaRecent ??= []);
export const recentCommands = () => recent.slice(0, 50);

const COMMANDS = new Set([
  "zadd", "zrangebyscore", "zrevrangebyscore", "zremrangebyscore", "zrevrange", "zrem", "zremrangebyrank", "zcard", "rename", "del",
  "hset", "hsetnx", "hdel", "hgetall", "hmget", "hget", "hincrby", "hlen", "sadd", "srem", "smembers", "scard",
  "expire", "set", "get", "ttl", "strlen", "lpush", "ltrim", "lrange", "llen", "type", "ping",
  "exists", "scan", "info", "eval",
]);

function fmt(name: string, args: unknown[]) {
  const shown = args.slice(0, 5).map((a) => {
    const s = String(a);
    return s.length > 42 ? `${s.slice(0, 40)}…` : s;
  });
  return `${name.toUpperCase()} ${shown.join(" ")}${args.length > 5 ? " …" : ""}`;
}

function record(trace: Trace, name: string, args: unknown[]) {
  const cmd = fmt(name, args);
  // Bulk seeding sends thousands of ZADDs: collapse consecutive identical command names.
  const lastCmd = trace.commands.at(-1);
  if (lastCmd && name === "zadd" && lastCmd.startsWith("ZADD ")) return;
  trace.commands.push(cmd);
  if (trace.quiet) return;
  recent.unshift({ at: new Date().toISOString(), cmd });
  if (recent.length > 50) recent.length = 50;
}

/** Wraps a client or a pipeline/multi so that each command call is recorded in `trace`. */
export function traced<T extends Redis | ChainableCommander>(target: T, trace: Trace): T {
  return new Proxy(target, {
    get(obj, prop, receiver) {
      const value = Reflect.get(obj, prop, receiver);
      if (typeof prop !== "string" || typeof value !== "function") return value;
      if (prop === "pipeline" || prop === "multi") {
        return (...args: unknown[]) => traced(value.apply(obj, args), trace);
      }
      if (!COMMANDS.has(prop.toLowerCase())) return value.bind(obj);
      return (...args: unknown[]) => {
        record(trace, prop, args);
        const result = value.apply(obj, args);
        // Pipeline commands return the pipeline itself: keep the proxy for chaining.
        return result === obj ? receiver : result;
      };
    },
  });
}
