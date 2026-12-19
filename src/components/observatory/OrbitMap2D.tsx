"use client";
import { AU_KM, BODIES, type BodyId, type PlanetId } from "@/lib/bodies";
import type { Vec3 } from "@/lib/ephemeris";
import { DISTANCE_K, toOverview } from "@/lib/scale";
import { ephemeris } from "@/lib/client/ephemeris-client";
import { useTime } from "@/lib/client/time-store";

const PLANETS = BODIES.filter((b) => b.id !== "sun");
const p: Vec3 = [0, 0, 0];
const s: Vec3 = [0, 0, 0];

/**
 * Fallback when WebGL is unavailable: the same JPL positions and the same sqrt distance compression,
 * seen from ecliptic north. Circles mark each mean distance (semi-major axis).
 */
export function OrbitMap2D({ selected, onSelect }: { selected: BodyId | null; onSelect: (id: BodyId) => void }) {
  const t = useTime((st) => st.t);
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <svg viewBox="-62 -62 124 124" className="h-full max-h-full w-full" role="img" aria-label="Carte 2D des orbites vue du pôle nord de l'écliptique">
        {PLANETS.map((b) => (
          <circle key={b.id} r={DISTANCE_K * Math.sqrt(b.semimajorAxisKm! / AU_KM)} fill="none" stroke={b.id === selected ? "#f2b45e" : "#6f8cc9"} strokeOpacity={b.id === selected ? 0.8 : 0.3} strokeWidth={0.15} />
        ))}
        <circle r={2} fill="#f2b45e" />
        {PLANETS.map((b) => {
          const pos = ephemeris.position(b.id as PlanetId, t, p);
          if (!pos) return null;
          toOverview(pos, s);
          const active = b.id === selected;
          return (
            <g key={b.id} transform={`translate(${s[0]} ${s[2]})`} onClick={() => onSelect(b.id)} className="cursor-pointer">
              <circle r={active ? 1.6 : 1.1} fill={b.tint} stroke={active ? "#f2b45e" : "none"} strokeWidth={0.3} />
              <text y={-2.2} textAnchor="middle" fontSize={2.4} fill={active ? "#f2b45e" : "#8a93ab"}>
                {b.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
