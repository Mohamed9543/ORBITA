import { z } from "zod";
import { isBodyId, type BodyId } from "@/lib/body-ids";
import { isMetricId, METRICS, ratio } from "@/lib/metrics";
// Previous snapshot fallback imports: metricValue from metrics, profileOf from profile.
import { errorResponse, fail, withRedis } from "@/server/api";
import { compare } from "@/server/repo";

const schema = z.object({
  a: z.string().refine(isBodyId),
  b: z.string().refine(isBodyId),
  metric: z.string().refine(isMetricId),
});

/** GET /api/compare?a=earth&b=jupiter&metric=radius — ratio computed from the stored values. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const parsed = schema.safeParse(Object.fromEntries(q));
  if (!parsed.success) return fail(400, "bad_request", "Expected body parameters a and b, and metric.");
  const { a, b, metric } = parsed.data as { a: BodyId; b: BodyId; metric: keyof typeof METRICS };
  try {
    /* Previous snapshot fallback:
    async () => ({
      metric, unit: METRICS[metric].unit,
      a: { id: a, name: BODY_BY_ID[a].name, value: metricValue(profileOf(BODY_BY_ID[a]), metric) },
      b: { id: b, name: BODY_BY_ID[b].name, value: metricValue(profileOf(BODY_BY_ID[b]), metric) },
    })
    */
    const res = await withRedis((r) => compare(r, a, b, metric));
    const value = ratio(res.data.b.value, res.data.a.value);
    if (value == null) {
      return fail(422, "metric_not_applicable", `${METRICS[metric].label} does not apply to the Sun.`, { ...res });
    }
    // ratio = b / a : « b vaut N fois a »
    return Response.json({ ...res, ratio: value });
  } catch (err) {
    return errorResponse(err);
  }
}
