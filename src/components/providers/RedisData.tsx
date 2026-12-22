"use client";

import { Database, RefreshCw } from "lucide-react";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { BODY_IDS, type BodyId } from "@/lib/body-ids";
import type { Body } from "@/lib/bodies";
import { BODY_VISUALS } from "@/lib/body-visuals";
import type { BodyProfile } from "@/lib/profile";
import { useI18n } from "./Preferences";
import { RedisDataContext, type RedisData } from "./RedisDataContext";
import { ephemeris } from "@/lib/client/ephemeris-client";

/** Only render the application after Redis has returned the complete set of profiles. */
export function RedisDataProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [profiles, setProfiles] = useState<BodyProfile[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/bodies", { cache: "no-store" });
      const json = await response.json();
      if (!response.ok || json.source !== "redis" || !Array.isArray(json.data) ||
        BODY_IDS.some((id) => !json.data.some((p: BodyProfile) => p.id === id && p.localized?.en && p.localized?.fr))) throw new Error("Redis data unavailable");
      const next = json.data as BodyProfile[];
      setProfiles((previous) => previous && JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
      setUnavailable(false);
    } catch {
      ephemeris.clear();
      setProfiles(null);
      setUnavailable(true);
    } finally {
      setRetrying(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 30000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [load]);

  const value = useMemo(() => {
    if (!profiles) return null;
    // Texture paths and tint are visual assets. All scientific fields come from Redis.
    const bodiesById = {} as Record<BodyId, Body>;
    for (const p of profiles) bodiesById[p.id] = { ...p, ...BODY_VISUALS[p.id] };
    const text = Object.fromEntries((["en", "fr"] as const).map((locale) => [locale,
      Object.fromEntries(profiles.map((p) => [p.id, p.localized[locale]])),
    ])) as RedisData["text"];
    return { profiles, bodiesById, text };
  }, [profiles]);

  if (!value) {
    return (
      <main className="grid min-h-dvh place-items-center px-5">
        <section className="w-full max-w-md rounded-panel border border-line bg-surface p-6 text-center">
          <Database size={28} aria-hidden className="mx-auto text-accent" />
          <h1 className="mt-3 font-serif text-2xl text-fg">{unavailable ? t.redis.required.title : t.redis.connecting}</h1>
          <p role="status" className="mt-2 text-base leading-relaxed text-fg-2">
            {unavailable ? t.redis.required.detail : t.redis.required.loading}
          </p>
          {unavailable && <>
            <code className="mt-4 block rounded-control bg-raised px-3 py-2 text-sm text-fg">docker compose up -d redis</code>
            <button type="button" onClick={() => { setRetrying(true); void load(); }} disabled={retrying} className="mt-4 inline-flex h-9 items-center gap-2 rounded-control bg-accent px-3 text-sm font-medium text-on-accent disabled:opacity-60">
              <RefreshCw size={15} aria-hidden className={retrying ? "animate-spin" : ""} /> {t.redis.required.retry}
            </button>
          </>}
        </section>
      </main>
    );
  }
  return <RedisDataContext.Provider value={value}>{children}</RedisDataContext.Provider>;
}

export function useRedisData() {
  const data = useContext(RedisDataContext);
  if (!data) throw new Error("RedisDataProvider is required");
  return data;
}
