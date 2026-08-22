import {
  ANONYMOUS_COOKIE,
  anonymousSessionCookie,
  getCookie,
} from "@/lib/server/auth";
import { getDatabase } from "@/lib/server/database";

export async function POST(request: Request) {
  const db = await getDatabase();
  if (!db) return Response.json({ visitorCount: 0, source: "unavailable" }, { status: 503 });

  const existingSession = getCookie(request, ANONYMOUS_COOKIE);
  const sessionId = existingSession || crypto.randomUUID();

  await db.prepare(`
    INSERT INTO site_visitors (anonymous_session_id)
    VALUES (?)
    ON CONFLICT(anonymous_session_id) DO UPDATE SET
      last_seen_at = datetime('now'),
      visit_count = site_visitors.visit_count + 1
  `).bind(sessionId).run();

  const audience = await db.prepare("SELECT COUNT(*) AS visitorCount FROM site_visitors")
    .first<{ visitorCount: number }>();
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (!existingSession) headers.set("Set-Cookie", anonymousSessionCookie(sessionId, request));

  return Response.json({ visitorCount: Number(audience?.visitorCount ?? 0), source: "d1" }, { headers });
}
