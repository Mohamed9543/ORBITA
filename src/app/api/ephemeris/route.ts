import { z } from "zod";
import { RANGE_END, RANGE_START } from "@/lib/ephemeris";
import { errorResponse, fail, withRedis } from "@/server/api";
import { getWindow, getWindowFromSnapshot } from "@/server/repo";

const MAX_SPAN_MS = 8 * 365.25 * 86_400_000;
const iso = z.iso.datetime({ offset: false }); // full ISO-8601 UTC timestamp ending in Z

/** GET /api/ephemeris?from=…Z&to=…Z — JPL samples of the 8 planets covering [from, to]. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const parsed = z.object({ from: iso, to: iso }).safeParse({ from: q.get("from"), to: q.get("to") });
  if (!parsed.success) return fail(400, "bad_request", "Paramètres from/to attendus au format ISO 8601 UTC (…Z).");
  let from = Date.parse(parsed.data.from);
  let to = Date.parse(parsed.data.to);
  if (from >= to) return fail(400, "bad_request", "from doit précéder to.");
  if (to < RANGE_START || from > RANGE_END) {
    return fail(422, "out_of_range", "Hors de la plage d'éphémérides disponible (2000–2040, UTC).");
  }
  from = Math.max(from, RANGE_START);
  to = Math.min(to, RANGE_END, from + MAX_SPAN_MS);
  try {
    const res = await withRedis((r) => getWindow(r, from, to), () => getWindowFromSnapshot(from, to));
    return Response.json({
      ...res,
      from,
      to,
      frame: "héliocentrique, écliptique J2000",
      units: { t: "ms (UTC)", position: "au", velocity: "au/j" },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
