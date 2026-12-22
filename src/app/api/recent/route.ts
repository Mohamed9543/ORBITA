import { cookies } from "next/headers";
import { z } from "zod";
import { isBodyId } from "@/lib/body-ids";
import { errorResponse, fail, sameOrigin, validVisitor, VISITOR_COOKIE, withRedis } from "@/server/api";
import { FAVORITES_TTL_S, keys } from "@/server/keys";
import { getRecentBodies, recordRecentBody } from "@/server/repo";

export async function GET() {
  const visitor = validVisitor((await cookies()).get(VISITOR_COOKIE)?.value);
  try {
    return Response.json(await withRedis((r) => visitor ? getRecentBodies(r, visitor) : Promise.resolve([]), { seed: false }));
  } catch (err) { return errorResponse(err); }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "forbidden", "Origin refused.");
  const parsed = z.object({ body: z.string().refine(isBodyId) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isBodyId(parsed.data.body)) return fail(400, "bad_request", "Expected a valid body identifier.");
  const body = parsed.data.body;
  const jar = await cookies();
  const visitor = validVisitor(jar.get(VISITOR_COOKIE)?.value) ?? crypto.randomUUID();
  try {
    const res = await withRedis((r) => recordRecentBody(r, visitor, body), { seed: false });
    jar.set(VISITOR_COOKIE, visitor, { httpOnly: true, sameSite: "lax", path: "/", maxAge: FAVORITES_TTL_S });
    return Response.json(res);
  } catch (err) { return errorResponse(err); }
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, "forbidden", "Origin refused.");
  const visitor = validVisitor((await cookies()).get(VISITOR_COOKIE)?.value);
  try {
    return Response.json(await withRedis(async (r) => {
      if (visitor) await r.del(keys.recent(visitor));
      return [];
    }, { seed: false }));
  } catch (err) { return errorResponse(err); }
}
