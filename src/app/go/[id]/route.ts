import { getCookie } from "@/lib/server/auth";
import { CLICK_DEDUP_SECONDS } from "@/lib/config/mural";
import { isSafeRedirectTarget } from "@/lib/domain/url";
import { getDatabase } from "@/lib/server/database";

type RedirectRouteProps = { params: Promise<{ id: string }> };

function anonymousSessionCookie(value: string, request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `mural_anon=${encodeURIComponent(value)}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}`;
}

export async function GET(request: Request, { params }: RedirectRouteProps) {
  const db = await getDatabase();
  if (!db) return Response.json({ error: "Analytics indisponível neste ambiente." }, { status: 503 });
  const { id } = await params;

  const advertisement = await db.prepare(`
    SELECT destination_url AS destinationUrl
    FROM advertisements
    WHERE id = ? AND status IN ('PAID', 'PUBLISHED')
    LIMIT 1
  `).bind(id).first<{ destinationUrl: string }>();
  if (!advertisement || !isSafeRedirectTarget(advertisement.destinationUrl)) {
    return Response.json({ error: "Anúncio indisponível." }, { status: 404 });
  }

  const existingSession = getCookie(request, "mural_anon");
  const sessionId = existingSession || crypto.randomUUID();
  const recent = await db.prepare(`
    SELECT id FROM click_events
    WHERE advertisement_id = ?
      AND anonymous_session_id = ?
      AND created_at >= datetime('now', ?)
    LIMIT 1
  `).bind(id, sessionId, `-${CLICK_DEDUP_SECONDS} seconds`).first<{ id: string }>();

  if (!recent) {
    const eventId = crypto.randomUUID();
    await db.batch([
      db.prepare(`
        INSERT INTO click_events (id, advertisement_id, anonymous_session_id, referrer, user_agent)
        VALUES (?, ?, ?, ?, ?)
      `).bind(
        eventId,
        id,
        sessionId,
        (request.headers.get("referer") ?? "").slice(0, 1000) || null,
        (request.headers.get("user-agent") ?? "").slice(0, 500) || null,
      ),
      db.prepare("UPDATE advertisements SET click_count = click_count + 1, updated_at = datetime('now') WHERE id = ?").bind(id),
    ]);
  }

  const headers = new Headers({ Location: advertisement.destinationUrl });
  if (!existingSession) headers.set("Set-Cookie", anonymousSessionCookie(sessionId, request));
  return new Response(null, { status: 302, headers });
}

