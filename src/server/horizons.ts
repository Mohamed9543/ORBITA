import type { Sample } from "@/lib/ephemeris";

/** NASA/JPL Horizons API client (vectors, heliocentric ecliptic J2000, au and au/day, UT time tags). */
const ENDPOINT = "https://ssd.jpl.nasa.gov/api/horizons.api";
const JD_UNIX_EPOCH = 2440587.5; // JD of 1970-01-01T00:00Z

export class HorizonsError extends Error {}
/** Thrown on a cache miss when live calls are disabled (HORIZONS_LIVE=0). */
export class LiveDisabled extends Error {}

export function horizonsUrl(command: string, start: string, stop: string, stepDays: number) {
  const q = new URLSearchParams({
    format: "json",
    COMMAND: `'${command}'`,
    OBJ_DATA: "'NO'",
    MAKE_EPHEM: "'YES'",
    EPHEM_TYPE: "'VECTORS'",
    CENTER: "'500@10'",
    REF_PLANE: "'ECLIPTIC'",
    REF_SYSTEM: "'ICRF'",
    OUT_UNITS: "'AU-D'",
    VEC_TABLE: "'2'",
    VEC_CORR: "'NONE'",
    VEC_LABELS: "'NO'",
    CSV_FORMAT: "'YES'",
    TIME_TYPE: "'UT'",
    START_TIME: `'${start}'`,
    STOP_TIME: `'${stop}'`,
    STEP_SIZE: `'${stepDays} d'`,
  });
  return `${ENDPOINT}?${q}`;
}

/** Parses the `result` text of a VECTORS/CSV response. Throws HorizonsError on any unexpected shape. */
export function parseVectors(result: unknown): Sample[] {
  if (typeof result !== "string") throw new HorizonsError("Horizons response has no result field");
  const start = result.indexOf("$$SOE");
  const end = result.indexOf("$$EOE");
  if (start < 0 || end < start) throw new HorizonsError("Missing $$SOE…$$EOE block");
  const rows = result.slice(start + 5, end).trim().split("\n").filter(Boolean);
  if (rows.length === 0) throw new HorizonsError("No samples returned");
  return rows.map((line) => {
    const c = line.split(",").map((s) => s.trim());
    const jd = Number(c[0]);
    const v = c.slice(2, 8).map(Number);
    if (!Number.isFinite(jd) || v.length !== 6 || v.some((n) => !Number.isFinite(n))) {
      throw new HorizonsError(`Unreadable row: ${line.slice(0, 60)}`);
    }
    const t = Math.round((jd - JD_UNIX_EPOCH) * 86_400_000);
    return [t, ...v] as Sample;
  });
}

export async function fetchVectors(command: string, start: string, stop: string, stepDays: number) {
  let res: Response;
  try {
    res = await fetch(horizonsUrl(command, start, stop, stepDays), {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch (err) {
    throw new HorizonsError(err instanceof Error && err.name === "TimeoutError" ? "Request timed out (10 s)" : "Network unavailable");
  }
  if (res.status === 503 || res.status === 429) throw new HorizonsError(`Service busy (HTTP ${res.status})`);
  if (!res.ok) throw new HorizonsError(`HTTP ${res.status}`);
  const json = (await res.json().catch(() => null)) as { result?: unknown; error?: string } | null;
  if (!json) throw new HorizonsError("Invalid JSON");
  if (json.error) throw new HorizonsError(json.error);
  return parseVectors(json.result);
}
