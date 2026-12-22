import { cookies } from "next/headers";
import { z } from "zod";
import { isBodyId, type BodyId } from "@/lib/body-ids";
import { isMetricId, type MetricId } from "@/lib/metrics";
import { errorResponse, fail, sameOrigin, validVisitor, VISITOR_COOKIE, withRedis } from "@/server/api";
import { FAVORITES_TTL_S } from "@/server/keys";
import { getSavedComparisons, setSavedComparison } from "@/server/repo";

const schema = z.object({ a: z.string().refine(isBodyId), b: z.string().refine(isBodyId), metric: z.string().refine(isMetricId) });

export async function GET() {
  const visitor = validVisitor((await cookies()).get(VISITOR_COOKIE)?.value);
  try {
    return Response.json(await withRedis((r) => visitor ? getSavedComparisons(r, visitor) : Promise.resolve([]), { seed: false }));
  } catch (err) {
    return errorResponse(err);
  }
}

async function mutate(req: Request, saved: boolean) {
  if (!sameOrigin(req)) return fail(403, "forbidden", "Origin refused.");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.a === parsed.data.b) return fail(400, "bad_request", "Choose two different bodies and a metric.");
  const jar = await cookies();
  const visitor = validVisitor(jar.get(VISITOR_COOKIE)?.value) ?? crypto.randomUUID();
  try {
    const result = await withRedis((r) => setSavedComparison(r, visitor, {
      a: parsed.data.a as BodyId, b: parsed.data.b as BodyId, metric: parsed.data.metric as MetricId,
    }, saved), { seed: false });
    jar.set(VISITOR_COOKIE, visitor, { httpOnly: true, sameSite: "lax", path: "/", maxAge: FAVORITES_TTL_S });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}

export const POST = (req: Request) => mutate(req, true);
export const DELETE = (req: Request) => mutate(req, false);
