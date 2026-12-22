"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BodyId } from "@/lib/body-ids";

/** Serialize writes so rapid selections retain their actual order in Redis. */
export function useRecentBodies() {
  const [ids, setIds] = useState<BodyId[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const mounted = useRef(false);

  const enqueue = useCallback((method: "GET" | "POST" | "DELETE", body?: BodyId) => {
    queue.current = queue.current.then(async () => {
      try {
        const response = await fetch("/api/recent", {
          method, cache: "no-store", ...(body && { headers: { "content-type": "application/json" }, body: JSON.stringify({ body }) }),
        });
        const json = await response.json();
        if (!response.ok) throw new Error("Redis unavailable");
        if (mounted.current) { setIds(json.data); setUnavailable(false); }
      } catch {
        if (mounted.current) setUnavailable(true);
      }
    });
  }, []);

  useEffect(() => {
    mounted.current = true;
    enqueue("GET");
    return () => { mounted.current = false; };
  }, [enqueue]);

  const record = useCallback((id: BodyId) => enqueue("POST", id), [enqueue]);
  const clear = useCallback(() => enqueue("DELETE"), [enqueue]);
  return { ids, unavailable, record, clear };
}
