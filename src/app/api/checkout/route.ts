import { z } from "zod";

import { getAuthenticatedUser, isSameOriginMutation } from "@/lib/server/auth";
import { caktoIdempotencyKey } from "@/lib/domain/payment-outcome";
import { createCaktoOffer } from "@/lib/server/cakto";
import { expireReservations, getDatabase } from "@/lib/server/database";

const schema = z.object({ reservationId: z.string().uuid() }).strict();

type CheckoutRow = {
  paymentId: string | null;
  checkoutUrl: string | null;
  paymentStatus: string | null;
  failureCode: string | null;
  idempotencyKey: string | null;
  expiresAt: string;
  amountCents: number;
  status: string;
};

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) {
    return Response.json({ error: "Origem da requisição não permitida." }, { status: 403 });
  }
  const db = await getDatabase();
  if (!db) return Response.json({ error: "Pagamento indisponível." }, { status: 503 });
  const user = await getAuthenticatedUser(request, db);
  if (!user) return Response.json({ error: "Entre para continuar.", code: "unauthorized" }, { status: 401 });

  let parsed: ReturnType<typeof schema.safeParse>;
  try {
    parsed = schema.safeParse(await request.json());
  } catch {
    return Response.json({ error: "Dados inválidos." }, { status: 400 });
  }
  if (!parsed.success) return Response.json({ error: "Informe apenas uma compra válida." }, { status: 400 });

  await expireReservations(db);
  const reservation = await db.prepare(`
    SELECT r.quoted_price_cents AS amountCents, r.expires_at AS expiresAt, r.status,
      p.id AS paymentId, p.checkout_url AS checkoutUrl, p.status AS paymentStatus,
      p.failure_code AS failureCode, p.idempotency_key AS idempotencyKey
    FROM reservations r LEFT JOIN payments p ON p.reservation_id = r.id
    WHERE r.id = ? AND r.user_id = ?
  `).bind(parsed.data.reservationId, user.id).first<CheckoutRow>();
  if (!reservation) return Response.json({ error: "Compra não encontrada." }, { status: 404 });
  if (reservation.status !== "ACTIVE") return Response.json({ error: "Essa intenção de compra expirou.", code: "expired" }, { status: 409 });
  if (reservation.checkoutUrl) {
    return Response.json({
      checkoutUrl: reservation.checkoutUrl,
      expiresAt: new Date(reservation.expiresAt.replace(" ", "T") + "Z").toISOString(),
      paymentStatus: reservation.paymentStatus,
    });
  }
  let paymentId = reservation.paymentId;
  let idempotencyKey = reservation.idempotencyKey;
  if (paymentId) {
    if (reservation.paymentStatus !== "REVIEW_REQUIRED" || reservation.failureCode !== "OFFER_CREATE_FAILED") {
      return Response.json({ error: "Seu checkout está sendo preparado. Tente novamente em instantes.", code: "checkout_pending" }, { status: 409 });
    }
    const retry = await db.prepare(`
      UPDATE payments SET status = 'PENDING', failure_code = NULL, failure_message = NULL,
        updated_at = datetime('now')
      WHERE id = ? AND status = 'REVIEW_REQUIRED' AND failure_code = 'OFFER_CREATE_FAILED'
    `).bind(paymentId).run();
    if (Number(retry.meta.changes ?? 0) !== 1) {
      return Response.json({ error: "Seu checkout está sendo preparado. Tente novamente em instantes.", code: "checkout_pending" }, { status: 409 });
    }
  } else {
    paymentId = crypto.randomUUID();
    idempotencyKey = caktoIdempotencyKey(parsed.data.reservationId);
    try {
      await db.prepare(`
        INSERT INTO payments (id, reservation_id, user_id, amount_cents, idempotency_key, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(paymentId, parsed.data.reservationId, user.id, reservation.amountCents, idempotencyKey, reservation.expiresAt).run();
    } catch {
      return Response.json({ error: "Seu checkout já está sendo preparado. Tente novamente em instantes.", code: "checkout_pending" }, { status: 409 });
    }
  }

  try {
    const offer = await createCaktoOffer({
      reservationId: parsed.data.reservationId,
      amountCents: reservation.amountCents,
    });
    await db.prepare(`
      UPDATE payments SET provider_offer_id = ?, checkout_url = ?, updated_at = datetime('now') WHERE id = ?
    `).bind(offer.offerId, offer.checkoutUrl, paymentId).run();
    return Response.json({
      checkoutUrl: offer.checkoutUrl,
      expiresAt: new Date(reservation.expiresAt.replace(" ", "T") + "Z").toISOString(),
      paymentStatus: "PENDING",
    }, { status: 201 });
  } catch (error: unknown) {
    await db.prepare(`
      UPDATE payments SET status = 'REVIEW_REQUIRED', failure_code = 'OFFER_CREATE_FAILED',
        failure_message = ?, updated_at = datetime('now') WHERE id = ?
    `).bind(error instanceof Error ? error.message : "unknown", paymentId).run();
    console.error(JSON.stringify({ event: "cakto_offer_create_failed", paymentId, error: error instanceof Error ? error.message : "unknown" }));
    return Response.json({ error: "Não foi possível abrir o pagamento agora." }, { status: 502 });
  }
}
