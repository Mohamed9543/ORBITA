import type { BodyProfile } from "./profile";

/** Comparable measurements. Each maps to exactly one Redis hash field with one scientific definition. */
export const METRICS = {
  radius: {
    label: "Rayon",
    field: "radius_km",
    unit: "km",
    definition: "Rayon moyen volumétrique : rayon d'une sphère de même volume.",
  },
  mass: {
    label: "Masse",
    field: "mass_kg",
    unit: "kg",
    definition: "Masse totale du corps.",
  },
  gravity: {
    label: "Gravité",
    field: "gravity_ms2",
    unit: "m/s²",
    definition:
      "Gravité de surface moyenne. Pour les géantes, mesurée au niveau de pression 1 bar ; pour le Soleil, à l'équateur.",
  },
  period: {
    label: "Période orbitale",
    field: "orbital_period_days",
    unit: "jours",
    definition: "Période sidérale : durée d'une révolution complète autour du Soleil.",
  },
  distance: {
    label: "Distance au Soleil",
    field: "semimajor_axis_km",
    unit: "km",
    definition: "Demi-grand axe de l'orbite : distance moyenne au Soleil.",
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
