import { errorResponse, withRedis } from "@/server/api";
import { inspect } from "@/server/repo";
import { isRedisDown } from "@/server/redis";
import { recentCommands } from "@/server/trace";

/** GET /api/redis/status — key inventory, counters, activity log and dataset provenance. */
export async function GET() {
  try {
    const res = await withRedis((r) => inspect(r), undefined, { seed: true, quiet: true });
    return Response.json({ ...res, recent: recentCommands() });
  } catch (err) {
    if (isRedisDown(err)) return Response.json({ redis: "down", recent: recentCommands() }, { status: 503 });
    return errorResponse(err);
  }
}
