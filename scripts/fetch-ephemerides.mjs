// Downloads heliocentric state vectors for the 8 planets from NASA/JPL Horizons
// and writes data/ephemeris-snapshot.json (committed, used for seeding Redis and offline demos).
// Usage: npm run fetch:ephemeris
import { writeFile, mkdir } from "node:fs/promises";

const START = "1999-09-01"; // padded: every body keeps a sample before 2000-01-01
const STOP = "2041-04-30"; // padded: and after 2040-12-31
// Horizons planet-center IDs (not system barycenters) and sampling step in days.
const PLANETS = [
  ["mercury", "199", 2],
  ["venus", "299", 4],
  ["earth", "399", 4],
  ["mars", "499", 8],
  ["jupiter", "599", 30],
  ["saturn", "699", 60],
  ["uranus", "799", 90],
  ["neptune", "899", 90],
];

const PARAMS = {
  format: "json",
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
};

function url(command, step) {
  const q = new URLSearchParams({
    ...PARAMS,
    COMMAND: `'${command}'`,
    START_TIME: `'${START}'`,
    STOP_TIME: `'${STOP}'`,
    STEP_SIZE: `'${step} d'`,
  });
  return `https://ssd.jpl.nasa.gov/api/horizons.api?${q}`;
}

// Same parsing rules as src/server/horizons.ts (kept dependency-free for a plain node script).
function parse(result) {
  const start = result.indexOf("$$SOE");
  const end = result.indexOf("$$EOE");
  if (start < 0 || end < 0) throw new Error("no $$SOE/$$EOE block in Horizons response");
  return result
    .slice(start + 5, end)
    .trim()
    .split("\n")
    .map((line) => {
      const c = line.split(",").map((s) => s.trim());
      const jd = Number(c[0]);
      const v = c.slice(2, 8).map(Number);
      if (!Number.isFinite(jd) || v.length !== 6 || v.some((n) => !Number.isFinite(n))) {
        throw new Error(`bad row: ${line}`);
      }
      // JD (UT) → Unix epoch ms. JD 2440587.5 = 1970-01-01T00:00Z.
      const t = Math.round((jd - 2440587.5) * 86_400_000);
      return [t, ...v.map((n) => Number(n.toPrecision(10)))];
    });
}

const bodies = {};
for (const [id, command, step] of PLANETS) {
  const res = await fetch(url(command, step), { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`${id}: ${json.error}`);
  const samples = parse(json.result);
  bodies[id] = { horizonsId: command, stepDays: step, samples };
  console.log(`${id.padEnd(8)} ${samples.length} samples`);
}

const snapshot = {
  source: "NASA/JPL Horizons API (https://ssd.jpl.nasa.gov/api/horizons.api)",
  retrievedAt: new Date().toISOString(),
  range: { start: "2000-01-01T00:00:00Z", stop: "2040-12-31T23:59:59Z" },
  sampledRange: { start: `${START}T00:00:00Z`, stop: `${STOP}T00:00:00Z` },
  frame: "Heliocentric (Sun body center, 500@10), ecliptic and mean equinox of J2000.0, ICRF",
  timeScale: "UTC (Horizons TIME_TYPE=UT); t = Unix epoch milliseconds",
  units: { position: "au", velocity: "au/day" },
  correction: "geometric (VEC_CORR=NONE)",
  sampleFormat: ["t_ms", "x", "y", "z", "vx", "vy", "vz"],
  bodies,
};

await mkdir("data", { recursive: true });
await writeFile("data/ephemeris-snapshot.json", JSON.stringify(snapshot));
console.log("wrote data/ephemeris-snapshot.json");
