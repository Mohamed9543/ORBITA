import { cookies } from "next/headers";
import { z } from "zod";
import { isBodyId, type BodyId } from "@/lib/bodies";
import { errorResponse, fail, sameOrigin, validVisitor, VISITOR_COOKIE, withRedis } from "@/server/api";
import { FAVORITES_TTL_S } from "@/server/keys";
import { getFavorites, setFavorite } from "@/server/repo";

/** GET /api/favorites — the visitor's saved bodies (Redis set). No cookie yet → empty list. */
export async function GET() {
  const visitor = validVisitor((await cookies()).get(VISITOR_COOKIE)?.value);
  if (!visitor) return Response.json({ data: [], redis: "up", source: "redis", redisMs: 0, commands: [] });
  try {
    return Response.json(await withRedis((r) => getFavorites(r, visitor), undefined, { seed: false }));
  } catch (err) {
    return errorResponse(err);
  }
}

const body = z.object({ body: z.string().refine(isBodyId) });

async function mutate(req: Request, saved: boolean) {
  if (!sameOrigin(req)) return fail(403, "forbidden", "Origine refusée.");
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "bad_request", "Corps attendu : { body: <identifiant> }.");
  const jar = await cookies();
  let visitor = validVisitor(jar.get(VISITOR_COOKIE)?.value);
  if (!visitor) {
    visitor = crypto.randomUUID();
    // No `secure` flag: the app is served over http://localhost.
    jar.set(VISITOR_COOKIE, visitor, { httpOnly: true, sameSite: "lax", path: "/", maxAge: FAVORITES_TTL_S });
  }
  try {
    const id = visitor;
    return Response.json(await withRedis((r) => setFavorite(r, id, parsed.data.body as BodyId, saved), undefined, { seed: false }));
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /api/favorites { body } — SADD. DELETE /api/favorites { body } — SREM (idempotent). */
export const POST = (req: Request) => mutate(req, true);
export const DELETE = (req: Request) => mutate(req, false);
