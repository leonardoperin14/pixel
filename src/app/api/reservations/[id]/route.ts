import { getAuthenticatedUser } from "@/lib/server/auth";
import { expireReservations, getDatabase } from "@/lib/server/database";

type ReservationRouteProps = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: ReservationRouteProps) {
  const db = await getDatabase();
  if (!db) return Response.json({ error: "Compras indisponíveis neste ambiente." }, { status: 503 });

  const user = await getAuthenticatedUser(request, db);
  if (!user) return Response.json({ error: "Sessão expirada.", code: "unauthorized" }, { status: 401 });
  const { id } = await params;

  await expireReservations(db);
  const reservation = await db.prepare(`
    SELECT
      r.id,
      r.advertisement_id AS advertisementId,
      r.x,
      r.y,
      r.width_cells AS width,
      r.height_cells AS height,
      r.quoted_price_cents AS quotedPriceCents,
      r.price_per_pixel_cents AS pricePerPixelCents,
      r.status,
      r.expires_at AS expiresAt,
      r.created_at AS createdAt,
      a.title,
      a.slug,
      a.status AS advertisementStatus,
      p.status AS paymentStatus,
      p.checkout_url AS checkoutUrl,
      p.failure_code AS failureCode
    FROM reservations r
    JOIN advertisements a ON a.id = r.advertisement_id
    LEFT JOIN payments p ON p.reservation_id = r.id
    WHERE r.id = ? AND r.user_id = ?
  `).bind(id, user.id).first<Record<string, unknown>>();

  if (!reservation) return Response.json({ error: "Compra não encontrada." }, { status: 404 });
  return Response.json({ reservation });
}

export async function DELETE(request: Request, { params }: ReservationRouteProps) {
  const db = await getDatabase();
  if (!db) return Response.json({ error: "Compras indisponíveis neste ambiente." }, { status: 503 });

  const user = await getAuthenticatedUser(request, db);
  if (!user) return Response.json({ error: "Sessão expirada.", code: "unauthorized" }, { status: 401 });
  const { id } = await params;

  const reservation = await db.prepare(`
    SELECT advertisement_id AS advertisementId
    FROM reservations
    WHERE id = ? AND user_id = ? AND status = 'ACTIVE'
  `).bind(id, user.id).first<{ advertisementId: string }>();
  if (!reservation) return Response.json({ error: "Compra ativa não encontrada." }, { status: 404 });

  await db.batch([
    db.prepare("DELETE FROM mural_cells WHERE reservation_id = ?").bind(id),
    db.prepare(`
      UPDATE payments SET status = 'EXPIRED', failure_code = 'USER_CANCELLED',
        failure_message = NULL, updated_at = datetime('now')
      WHERE reservation_id = ? AND status IN ('PENDING', 'REVIEW_REQUIRED')
    `).bind(id),
    db.prepare("UPDATE reservations SET status = 'CANCELLED' WHERE id = ? AND user_id = ? AND status = 'ACTIVE'").bind(id, user.id),
    db.prepare("UPDATE advertisements SET status = 'CANCELLED', updated_at = datetime('now') WHERE id = ? AND user_id = ? AND status = 'RESERVED'").bind(reservation.advertisementId, user.id),
  ]);

  return Response.json({ ok: true });
}
