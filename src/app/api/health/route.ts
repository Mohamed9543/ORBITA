import { ready } from "@/server/redis";

/** GET /api/health — Redis liveness for the status indicator (one PING, nothing recorded). */
export async function GET() {
  try {
    const r = await ready();
    const t0 = performance.now();
    await r.ping();
    return Response.json({ redis: "up", pingMs: performance.now() - t0 });
  } catch {
    return Response.json({ redis: "down" }, { status: 503 });
  }
}
