import { z } from "zod";

import { IMPRESSION_DEDUP_SECONDS } from "@/lib/config/mural";
import {
  ANONYMOUS_COOKIE,
  anonymousSessionCookie,
  getCookie,
} from "@/lib/server/auth";
import { getDatabase } from "@/lib/server/database";

const schema = z.object({
  advertisementIds: z.array(z.string().uuid()).min(1).max(25),
}).strict();

export async function POST(request: Request) {
  const db = await getDatabase();
  if (!db) return Response.json({ error: "Analytics indisponível." }, { status: 503 });

  let parsed: ReturnType<typeof schema.safeParse>;
  try {
    parsed = schema.safeParse(await request.json());
  } catch {
    return Response.json({ error: "Dados inválidos." }, { status: 400 });
  }
  if (!parsed.success) return Response.json({ error: "Anúncios inválidos." }, { status: 400 });

  const advertisementIds = [...new Set(parsed.data.advertisementIds)];
  const existingSession = getCookie(request, ANONYMOUS_COOKIE);
  const sessionId = existingSession || crypto.randomUUID();
  const placeholders = advertisementIds.map(() => "?").join(", ");
  const published = await db.prepare(`
    SELECT id FROM advertisements
    WHERE id IN (${placeholders}) AND status IN ('PAID', 'PUBLISHED')
  `).bind(...advertisementIds).all<{ id: string }>();
  const publishedIds = published.results.map((row) => row.id);
  if (publishedIds.length === 0) {
    const headers = new Headers({ "Cache-Control": "no-store" });
    if (!existingSession) headers.set("Set-Cookie", anonymousSessionCookie(sessionId, request));
    return Response.json({ ok: true, counted: 0 }, { headers });
  }
  const publishedPlaceholders = publishedIds.map(() => "?").join(", ");
  const recent = await db.prepare(`
    SELECT advertisement_id AS advertisementId
    FROM impression_dedup
    WHERE anonymous_session_id = ?
      AND advertisement_id IN (${publishedPlaceholders})
      AND counted_at >= datetime('now', ?)
  `).bind(sessionId, ...publishedIds, `-${IMPRESSION_DEDUP_SECONDS} seconds`)
    .all<{ advertisementId: string }>();
  const recentIds = new Set(recent.results.map((row) => row.advertisementId));
  const countableIds = publishedIds.filter((id) => !recentIds.has(id));

  for (const advertisementId of countableIds) {
    await db.batch([
      db.prepare(`
        INSERT INTO impression_dedup (advertisement_id, anonymous_session_id, counted_at)
        SELECT id, ?, datetime('now') FROM advertisements
        WHERE id = ? AND status IN ('PAID', 'PUBLISHED')
        ON CONFLICT(advertisement_id, anonymous_session_id)
        DO UPDATE SET counted_at = datetime('now')
      `).bind(sessionId, advertisementId),
      db.prepare(`
        INSERT INTO impression_events (id, advertisement_id, anonymous_session_id)
        SELECT ?, id, ? FROM advertisements
        WHERE id = ? AND status IN ('PAID', 'PUBLISHED')
      `).bind(crypto.randomUUID(), sessionId, advertisementId),
      db.prepare(`
        UPDATE advertisements
        SET impression_count = impression_count + 1, updated_at = datetime('now')
        WHERE id = ? AND status IN ('PAID', 'PUBLISHED')
      `).bind(advertisementId),
    ]);
  }

  const headers = new Headers({ "Cache-Control": "no-store" });
  if (!existingSession) headers.set("Set-Cookie", anonymousSessionCookie(sessionId, request));
  return Response.json({ ok: true, counted: countableIds.length }, { headers });
}
