import { errorResponse, withRedis } from "@/server/api";
import { getProfiles /*, getProfilesFromSnapshot */ } from "@/server/repo";

/** GET /api/bodies — scientific profiles of the Sun and the 8 planets (Redis hashes). */
export async function GET() {
  try {
    // Previous fallback: async () => getProfilesFromSnapshot()
    return Response.json(await withRedis((r) => getProfiles(r)));
  } catch (err) {
    return errorResponse(err);
  }
}
