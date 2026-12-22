import { errorResponse, fail, sameOrigin, withRedis } from "@/server/api";
import { ensureSeeded } from "@/server/repo";

/** POST /api/redis/seed — reloads the committed JPL snapshot and NASA profiles into Redis. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "forbidden", "Origin refused.");
  try {
    const res = await withRedis((r) => ensureSeeded(r, true), { seed: false });
    if (res.data === "seeding") return fail(409, "seeding", "A dataset reload is already in progress.");
    return Response.json(res);
  } catch (err) {
    return errorResponse(err);
  }
}
