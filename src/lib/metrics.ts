import type { BodyProfile } from "./profile";

/** Comparable measurements. Each maps to exactly one Redis hash field with one scientific definition. */
export const METRICS = {
  radius: {
    label: "Radius",
    field: "radius_km",
    unit: "km",
    definition: "Volumetric mean radius: the radius of a sphere with the same volume.",
  },
  mass: {
    label: "Mass",
    field: "mass_kg",
    unit: "kg",
    definition: "Total mass of the body.",
  },
  gravity: {
    label: "Gravity",
    field: "gravity_ms2",
    unit: "m/s²",
    definition:
      "Mean surface gravity, at the 1 bar level for giant planets and at the equator for the Sun.",
  },
  period: {
    label: "Orbital period",
    field: "orbital_period_days",
    unit: "days",
    definition: "Sidereal period: time for one complete orbit around the Sun.",
  },
  distance: {
    label: "Distance from the Sun",
    field: "semimajor_axis_km",
    unit: "km",
    definition: "Semi-major axis of the orbit.",
  },
} as const;

export type MetricId = keyof typeof METRICS;
export const METRIC_IDS = Object.keys(METRICS) as MetricId[];
export const isMetricId = (v: unknown): v is MetricId => typeof v === "string" && v in METRICS;

export function metricValue(p: BodyProfile, m: MetricId): number | null {
  switch (m) {
    case "radius":
      return p.radiusKm;
    case "mass":
      return p.massKg;
    case "gravity":
      return p.gravityMs2;
    case "period":
      return p.orbitalPeriodDays;
    case "distance":
      return p.semimajorAxisKm;
  }
}

/** Ratio a/b computed from the stored values, or null when the metric does not apply to one body. */
export function ratio(a: number | null, b: number | null): number | null {
  if (a == null || b == null || b === 0) return null;
  return a / b;
}
