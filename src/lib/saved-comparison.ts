import { isBodyId, type BodyId } from "./body-ids";
import { isMetricId, type MetricId } from "./metrics";

export type SavedComparison = { a: BodyId; b: BodyId; metric: MetricId };
export const comparisonMember = ({ a, b, metric }: SavedComparison) => `${a}:${b}:${metric}`;

export function parseComparison(member: string): SavedComparison | null {
  const [a, b, metric, extra] = member.split(":");
  return !extra && isBodyId(a) && isBodyId(b) && a !== b && isMetricId(metric) ? { a, b, metric } : null;
}
