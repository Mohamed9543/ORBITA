"use client";
import { AU_KM, PLANET_IDS, type BodyId } from "@/lib/body-ids";
import type { Vec3 } from "@/lib/ephemeris";
import { DISTANCE_K, toOverview } from "@/lib/scale";
import { ephemeris } from "@/lib/client/ephemeris-client";
import { useTime } from "@/lib/client/time-store";
import { useI18n } from "@/components/providers/Preferences";
import { useRedisData } from "@/components/providers/RedisData";

const p: Vec3 = [0, 0, 0];
const s: Vec3 = [0, 0, 0];

/**
 * Fallback when WebGL is unavailable: the same JPL positions and the same square-root distance
 * compression, seen from ecliptic north. Circles mark each mean distance (semi-major axis).
 * Planets are real buttons, so the map works with the keyboard too.
 */
export function OrbitMap2D({ selected, onSelect }: { selected: BodyId | null; onSelect: (id: BodyId) => void }) {
  const t = useTime((st) => st.t);
  const { t: tr, bodies } = useI18n();
  const { bodiesById } = useRedisData();
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <svg viewBox="-62 -62 124 124" className="h-full max-h-full w-full" role="group" aria-label={tr.scene.map2d}>
        {PLANET_IDS.map((id) => (
          <circle
            key={id}
            r={DISTANCE_K * Math.sqrt((bodiesById[id].semimajorAxisKm ?? 0) / AU_KM)}
            fill="none"
            stroke={id === selected ? "#f2b45e" : "#7391cf"}
            strokeOpacity={id === selected ? 0.85 : 0.32}
            strokeWidth={0.15}
          />
        ))}
        <circle r={2} fill="#f2b45e" role="button" tabIndex={0} aria-label={bodies.sun.name} onClick={() => onSelect("sun")} className="cursor-pointer" />
        {PLANET_IDS.map((id) => {
          const pos = ephemeris.position(id, t, p);
          if (!pos) return null;
          toOverview(pos, s);
          const active = id === selected;
          return (
            <g
              key={id}
              transform={`translate(${s[0]} ${s[2]})`}
              role="button"
              tabIndex={0}
              aria-label={bodies[id].name}
              aria-pressed={active}
              onClick={() => onSelect(id)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(id))}
              className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-[#f2b45e]"
            >
              <circle r={active ? 1.6 : 1.1} fill={bodiesById[id].tint} stroke={active ? "#f2b45e" : "transparent"} strokeWidth={0.35} />
              <text y={-2.2} textAnchor="middle" fontSize={2.4} fill={active ? "#f2b45e" : "#aab2c8"}>
                {bodies[id].name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
