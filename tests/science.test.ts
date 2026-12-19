import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BODY_BY_ID } from "@/lib/bodies";
import { interpolate, osculatingOrbit, type Sample } from "@/lib/ephemeris";
import { METRICS, metricValue, ratio } from "@/lib/metrics";
import { profileOf } from "@/lib/profile";
import { eclipticToScene } from "@/lib/scale";
import { parseVectors } from "@/server/horizons";

const fixture = JSON.parse(readFileSync("tests/fixtures/horizons-mercury-2026-01.json", "utf8"));
const daily = parseVectors(fixture.result); // Mercury, 1-day step, January 2026 (real JPL output)

describe("Horizons parser", () => {
  it("reads every row of the $$SOE…$$EOE block as [t, x, y, z, vx, vy, vz]", () => {
    expect(daily).toHaveLength(31);
    expect(daily[0][0]).toBe(Date.UTC(2026, 0, 1));
    expect(daily[1][0] - daily[0][0]).toBe(86_400_000);
    for (const s of daily) expect(Math.hypot(s[1], s[2], s[3])).toBeGreaterThan(0.3); // Mercury: 0.31–0.47 au
  });
  it("rejects a response without an ephemeris block", () => {
    expect(() => parseVectors("no data")).toThrow();
  });
});

describe("Hermite interpolation", () => {
  it("rebuilds held-out daily JPL positions from a 2-day grid to better than 1e-5 au", () => {
    const grid = daily.filter((_, i) => i % 2 === 0); // the snapshot's Mercury step
    let worst = 0;
    for (let i = 1; i < daily.length - 1; i += 2) {
      const p = interpolate(grid, daily[i][0])!;
      worst = Math.max(worst, Math.hypot(p[0] - daily[i][1], p[1] - daily[i][2], p[2] - daily[i][3]));
    }
    expect(worst).toBeLessThan(1e-5); // 1e-5 au ≈ 1 500 km
  });
  it("never extrapolates outside the samples", () => {
    expect(interpolate(daily, daily[0][0] - 1)).toBeNull();
    expect(interpolate(daily, daily.at(-1)![0] + 86_400_000)).toBeNull();
  });
});

describe("Frames and orbits", () => {
  it("maps ecliptic J2000 to the scene so orbits run counter-clockwise seen from +Y", () => {
    const s = daily[0];
    const r = eclipticToScene([s[1], s[2], s[3]]);
    const v = eclipticToScene([s[4], s[5], s[6]]);
    const hy = r[2] * v[0] - r[0] * v[2]; // y component of r × v
    expect(hy).toBeGreaterThan(0);
  });
  it("draws an osculating ellipse that passes through the JPL positions a month later", () => {
    const orbit = osculatingOrbit(daily[0] as Sample, BODY_BY_ID.mercury.massKg, 2048);
    const later = daily[30];
    const d = Math.min(...orbit.map((p) => Math.hypot(p[0] - later[1], p[1] - later[2], p[2] - later[3])));
    expect(d).toBeLessThan(2e-3);
  });
});

describe("Comparison ratios", () => {
  it("computes Jupiter / Earth from the stored NASA values", () => {
    const e = profileOf(BODY_BY_ID.earth);
    const j = profileOf(BODY_BY_ID.jupiter);
    expect(ratio(metricValue(j, "radius"), metricValue(e, "radius"))).toBeCloseTo(69911 / 6371, 10);
    expect(ratio(metricValue(j, "mass"), metricValue(e, "mass"))).toBeCloseTo(317.83, 1);
  });
  it("returns null when the metric does not apply (Sun has no orbital period)", () => {
    const sun = profileOf(BODY_BY_ID.sun);
    expect(ratio(metricValue(sun, "period"), 365.256)).toBeNull();
    expect(METRICS.period.field).toBe("orbital_period_days");
  });
});
