import { z } from "zod";
import { PLANET_IDS, type PlanetId } from "@/lib/bodies";
import { errorResponse, fail, sameOrigin, withRedis } from "@/server/api";
import { HorizonsError, LiveDisabled } from "@/server/horizons";
import { bump, logEvent, refreshFromHorizons } from "@/server/repo";
import { ready } from "@/server/redis";

const schema = z.object({ body: z.enum(PLANET_IDS as [PlanetId, ...PlanetId[]]) });

/** POST /api/horizons/refresh { body } — cache-aside refresh of today ±30 d from NASA/JPL Horizons. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "forbidden", "Origine refusée.");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "bad_request", "Corps attendu : { body: <planète> }.");
  const live = process.env.HORIZONS_LIVE !== "0";
  try {
    // Offline mode (HORIZONS_LIVE=0): the Redis cache can still answer, a miss never reaches JPL.
    const res = await withRedis((r) => refreshFromHorizons(r, parsed.data.body, live));
    return Response.json(res);
  } catch (err) {
    if (err instanceof LiveDisabled) {
      return fail(409, "live_disabled", "Mode hors-ligne (HORIZONS_LIVE=0) : aucune réponse JPL en cache pour cette fenêtre.");
    }
    if (err instanceof HorizonsError) {
      try {
        const r = await ready();
        await bump(r, "refresh_fail");
        await logEvent(r, "refresh_fail", `JPL Horizons : ${err.message}`, { error: err.message });
      } catch {}
      return fail(502, "horizons_unavailable", `JPL Horizons n'a pas répondu correctement : ${err.message}. Les données existantes restent utilisées.`);
    }
    return errorResponse(err);
  }
}
