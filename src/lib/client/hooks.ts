"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { BodyId } from "@/lib/bodies";
import type { BodyProfile } from "@/lib/profile";
import { ephemeris } from "./ephemeris-client";

export type Envelope<T> = { data: T; redis: "up" | "down"; source: "redis" | "snapshot"; redisMs: number; commands: string[] };

/** Scientific profiles, read from the Redis hashes through /api/bodies. */
export function useProfiles() {
  const [res, setRes] = useState<Envelope<BodyProfile[]> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/bodies")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.message);
        setRes(json);
      })
      .catch((e: Error) => setError(e.message));
  }, []);
  return { res, error };
}

/** Saved bodies of this visitor (Redis set). */
export function useFavorites() {
  const [ids, setIds] = useState<BodyId[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [lastCommands, setLastCommands] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/favorites")
      .then((r) => r.json())
      .then((json) => {
        if (json.error) return setUnavailable(true);
        setIds(json.data);
      })
      .catch(() => setUnavailable(true));
  }, []);

  const toggle = useCallback(
    async (id: BodyId) => {
      const saved = ids.includes(id);
      setIds((cur) => (saved ? cur.filter((x) => x !== id) : [...cur, id])); // optimistic
      const res = await fetch("/api/favorites", {
        method: saved ? "DELETE" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: id }),
      }).catch(() => null);
      const json = res ? await res.json().catch(() => null) : null;
      if (!res?.ok || !json) {
        setIds((cur) => (saved ? [...cur, id] : cur.filter((x) => x !== id))); // roll back
        setUnavailable(true);
        return;
      }
      setUnavailable(false);
      setIds(json.data);
      setLastCommands(json.commands);
    },
    [ids],
  );

  return { ids, toggle, unavailable, lastCommands };
}

export function useEphemerisStatus() {
  return useSyncExternalStore(ephemeris.subscribe, ephemeris.getStatus, ephemeris.getStatus);
}

/** Lightweight Redis liveness poll (every 10 s) for the status indicator and banner. */
export function useRedisHealth() {
  const [up, setUp] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    const check = () =>
      fetch("/api/health")
        .then((r) => alive && setUp(r.ok))
        .catch(() => alive && setUp(false));
    check();
    const id = setInterval(check, 10_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return up;
}
