import { getAuthenticatedUser, isSameOriginMutation } from "@/lib/server/auth";
import { findPaidCaktoOrderByOffer } from "@/lib/server/cakto";
import { processCaktoApproval } from "@/lib/server/cakto-approval";
import { expireReservations, getDatabase } from "@/lib/server/database";

type ReservationRouteProps = { params: Promise<{ id: string }> };

type ReservationStatusRow = Record<string, unknown> & {
  id: string;
  status: string;
  paymentId: string | null;
  providerOfferId: string | null;
  paymentStatus: string | null;
};

async function loadReservationStatus(db: NonNullable<Awaited<ReturnType<typeof getDatabase>>>, id: string, userId: string) {
  return db.prepare(`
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
      p.id AS paymentId,
      p.provider_offer_id AS providerOfferId,
      p.status AS paymentStatus,
      p.checkout_url AS checkoutUrl,
      p.failure_code AS failureCode
    FROM reservations r
    JOIN advertisements a ON a.id = r.advertisement_id
    LEFT JOIN payments p ON p.reservation_id = r.id
    WHERE r.id = ? AND r.user_id = ?
  `).bind(id, userId).first<ReservationStatusRow>();
}

export async function GET(request: Request, { params }: ReservationRouteProps) {
  const headers = { "Cache-Control": "no-store" };
  const db = await getDatabase();
  if (!db) return Response.json({ error: "Compras indisponíveis neste ambiente." }, { status: 503, headers });

  const user = await getAuthenticatedUser(request, db);
  if (!user) return Response.json({ error: "Sessão expirada.", code: "unauthorized" }, { status: 401, headers });
  const { id } = await params;

  await expireReservations(db);
  let reservation = await loadReservationStatus(db, id, user.id);

  if (!reservation) return Response.json({ error: "Compra não encontrada." }, { status: 404, headers });
  if (reservation.paymentId && reservation.providerOfferId
    && ["PENDING", "ABANDONED", "EXPIRED"].includes(reservation.paymentStatus ?? "")) {
    const claim = await db.prepare(`
      UPDATE payments SET updated_at = datetime('now')
      WHERE id = ? AND status IN ('PENDING', 'ABANDONED', 'EXPIRED')
        AND updated_at <= datetime('now', '-15 seconds')
    `).bind(reservation.paymentId).run();
    if (Number(claim.meta.changes ?? 0) === 1) {
      try {
        const paid = await findPaidCaktoOrderByOffer(reservation.providerOfferId);
        if (paid) {
          await processCaktoApproval({
            db,
            eventId: `reconcile:${paid.order.id}`,
            orderId: paid.order.id,
            offerId: reservation.providerOfferId,
            expectedProductId: paid.expectedProductId,
          });
          reservation = await loadReservationStatus(db, id, user.id) ?? reservation;
        }
      } catch (error: unknown) {
        console.error(JSON.stringify({
          event: "cakto_status_reconciliation_failed",
          paymentId: reservation.paymentId,
          error: error instanceof Error ? error.message : "unknown",
        }));
      }
    }
  }

  const publicReservation: Record<string, unknown> = { ...reservation };
  delete publicReservation.paymentId;
  delete publicReservation.providerOfferId;
  return Response.json({ reservation: publicReservation }, { headers });
}

export async function DELETE(request: Request, { params }: ReservationRouteProps) {
  if (!isSameOriginMutation(request)) {
    return Response.json({ error: "Origem da requisição não permitida." }, { status: 403 });
  }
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
