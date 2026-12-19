import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PlanetId } from "@/lib/bodies";
import type { Sample } from "@/lib/ephemeris";

/** The committed JPL Horizons snapshot (data/ephemeris-snapshot.json), loaded once per process. */
export type Snapshot = {
  source: string;
  retrievedAt: string;
  range: { start: string; stop: string };
  sampledRange: { start: string; stop: string };
  frame: string;
  timeScale: string;
  units: { position: string; velocity: string };
  correction: string;
  bodies: Record<PlanetId, { horizonsId: string; stepDays: number; samples: Sample[] }>;
};

const g = globalThis as unknown as { orbitaSnapshot?: Promise<Snapshot> };

export function loadSnapshot(): Promise<Snapshot> {
  g.orbitaSnapshot ??= readFile(path.join(process.cwd(), "data", "ephemeris-snapshot.json"), "utf8").then(
    (text) => JSON.parse(text) as Snapshot,
  );
  return g.orbitaSnapshot;
}

/** Redis sorted-set member for a sample: "t|x|y|z|vx|vy|vz" (deterministic number formatting). */
export const encodeSample = (s: Sample) => s.map((n, i) => (i === 0 ? String(n) : String(Number(n.toPrecision(10))))).join("|");
export const decodeSample = (m: string) => m.split("|").map(Number) as Sample;
