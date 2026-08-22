import { getCloudflareContext } from "@opennextjs/cloudflare";
import { z } from "zod";

import { constantTimeStringEqual } from "@/lib/server/auth";
import { loadCaktoOrder } from "@/lib/server/cakto";
import {
  canApplyCaktoStatusEvent,
  caktoWebhookEventId,
  isMuralCellConflict,
  moneyValueToCents,
  validateCaktoApproval,
} from "@/lib/domain/payment-outcome";
import { expireReservations, getDatabase, type D1DatabaseBinding } from "@/lib/server/database";

const webhookSchema = z.object({
  secret: z.string(),
  event: z.string().min(1).max(100),
  data: z.object({
    id: z.string().min(1).max(200),
    baseAmount: z.union([z.number().finite(), z.string().trim().min(1).max(40)]).optional(),
    product: z.object({ id: z.string().optional(), short_id: z.string().optional() }).passthrough().optional(),
    offer: z.object({
      id: z.string(),
      price: z.union([z.number().finite(), z.string().trim().min(1).max(40)]).optional(),
    }).passthrough(),
  }).passthrough(),
}).passthrough();

type PaymentRow = {
  id: string;
  reservationId: string;
  advertisementId: string;
  offerId: string;
  amountCents: number;
  paymentStatus: string;
  reservationStatus: string;
  expiresAt: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

async function alreadyProcessed(db: D1DatabaseBinding, eventId: string): Promise<boolean> {
  return Boolean(await db.prepare("SELECT 1 AS found FROM webhook_events WHERE provider = 'CAKTO' AND provider_event_id = ?")
    .bind(eventId).first<{ found: number }>());
}

function webhookInsert(db: D1DatabaseBinding, eventId: string) {
  return db.prepare("INSERT INTO webhook_events (provider, provider_event_id) VALUES ('CAKTO', ?)").bind(eventId);
}

async function queueUnfulfilledRefund(input: {
  db: D1DatabaseBinding;
  eventId: string;
  payment: PaymentRow;
  orderId: string;
  failureCode: "AREA_ALREADY_SOLD" | "LATE_PAYMENT_REFUND" | "UNSUPPORTED_PAYMENT_METHOD";
}): Promise<Response> {
  const { db, eventId, payment, orderId, failureCode } = input;
  await db.batch([
    webhookInsert(db, eventId),
    db.prepare(`
      UPDATE payments SET status = 'REFUND_PENDING', provider_order_id = ?,
        refund_requested_at = NULL, failure_code = ?, failure_message = NULL,
        updated_at = datetime('now') WHERE id = ?
    `).bind(orderId, failureCode, payment.id),
    db.prepare(`
      UPDATE reservations SET status = 'CANCELLED'
      WHERE id = ? AND status IN ('ACTIVE', 'EXPIRED')
    `).bind(payment.reservationId),
    db.prepare(`
      UPDATE advertisements SET status = 'CANCELLED', updated_at = datetime('now')
      WHERE id = ? AND status = 'RESERVED'
    `).bind(payment.advertisementId),
  ]);
  return Response.json({ ok: true, refundQueued: true, reason: failureCode });
}

export async function POST(request: Request) {
  const db = await getDatabase();
  if (!db) return Response.json({ error: "Banco indisponível." }, { status: 503 });
  let expectedSecret: string | undefined;
  let productId: string | undefined;
  try {
    const { env } = await getCloudflareContext({ async: true });
    expectedSecret = env.CAKTO_WEBHOOK_SECRET;
    productId = env.CAKTO_PRODUCT_ID;
  } catch {
    // Plain `next dev` loads server-only credentials from .env.local.
  }
  expectedSecret ||= process.env.CAKTO_WEBHOOK_SECRET;
  productId ||= process.env.CAKTO_PRODUCT_ID;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400 });
  }
  const parsed = webhookSchema.safeParse(payload);
  if (!parsed.success || !expectedSecret || !constantTimeStringEqual(parsed.success ? parsed.data.secret : "", expectedSecret)) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }

  const { event, data } = parsed.data;
  const eventId = caktoWebhookEventId(event, data.id);
  if (await alreadyProcessed(db, eventId)) return Response.json({ ok: true, duplicate: true });

  await expireReservations(db);
  const payment = await db.prepare(`
    SELECT p.id, p.reservation_id AS reservationId, r.advertisement_id AS advertisementId,
      p.provider_offer_id AS offerId, p.amount_cents AS amountCents, p.status AS paymentStatus,
      r.status AS reservationStatus, r.expires_at AS expiresAt,
      r.x, r.y, r.width_cells AS width, r.height_cells AS height
    FROM payments p JOIN reservations r ON r.id = p.reservation_id
    WHERE p.provider_offer_id = ?
  `).bind(data.offer.id).first<PaymentRow>();
  if (!payment) {
    await webhookInsert(db, eventId).run();
    console.warn(JSON.stringify({ event: "cakto_payment_not_found", providerEvent: eventId, offerId: data.offer.id }));
    return Response.json({ ok: true, ignored: true });
  }

  if (event === "purchase_approved") {
    if (payment.paymentStatus === "APPROVED") {
      try {
        await webhookInsert(db, eventId).run();
      } catch {
        // A concurrent delivery may have inserted the event first.
      }
      return Response.json({ ok: true, duplicate: true });
    }

    let confirmedOrder: Awaited<ReturnType<typeof loadCaktoOrder>>;
    try {
      confirmedOrder = await loadCaktoOrder(data.id);
    } catch (error: unknown) {
      console.error(JSON.stringify({ event: "cakto_order_confirmation_failed", orderId: data.id, error: error instanceof Error ? error.message : "unknown" }));
      return Response.json({ error: "Confirmação do pedido indisponível." }, { status: 503 });
    }
    const amountCents = moneyValueToCents(confirmedOrder.baseAmount) ?? -1;
    const receivedProduct = confirmedOrder.productId;
    const orderBelongsToPayment = Boolean(
      productId
      && receivedProduct === productId
      && data.offer.id === payment.offerId
      && amountCents === payment.amountCents
      && confirmedOrder.status === "paid",
    );
    if (orderBelongsToPayment && confirmedOrder.paymentMethod !== "pix") {
      return queueUnfulfilledRefund({
        db,
        eventId,
        payment,
        orderId: data.id,
        failureCode: "UNSUPPORTED_PAYMENT_METHOD",
      });
    }
    const valid = validateCaktoApproval({
      expectedProductId: productId,
      receivedProductId: receivedProduct,
      expectedOfferId: payment.offerId,
      receivedOfferId: data.offer.id,
      expectedAmountCents: payment.amountCents,
      receivedAmountCents: amountCents,
      receivedPaymentMethod: confirmedOrder.paymentMethod,
      receivedOrderStatus: confirmedOrder.status,
    });
    if (!valid) {
      await db.batch([
        webhookInsert(db, eventId),
        db.prepare(`
          UPDATE payments SET status = 'REVIEW_REQUIRED', provider_order_id = ?,
            failure_code = 'PAYMENT_MISMATCH', failure_message = ?, updated_at = datetime('now') WHERE id = ?
        `).bind(data.id, `product=${receivedProduct ?? "missing"};offer=${data.offer.id};amount=${amountCents};method=${confirmedOrder.paymentMethod};status=${confirmedOrder.status}`, payment.id),
        db.prepare("INSERT INTO operational_alerts (id, payment_id, kind, message) VALUES (?, ?, 'PAYMENT_MISMATCH', ?)")
          .bind(crypto.randomUUID(), payment.id, `Webhook aprovado divergente: ${eventId}`),
      ]);
      return Response.json({ ok: true, reviewRequired: true });
    }

    const active = await db.prepare("SELECT status, expires_at AS expiresAt FROM reservations WHERE id = ?")
      .bind(payment.reservationId).first<{ status: string; expiresAt: string }>();
    if (active?.status === "ACTIVE" && new Date(active.expiresAt.replace(" ", "T") + "Z").getTime() > Date.now()) {
      try {
        await db.batch([
          webhookInsert(db, eventId),
          db.prepare(`
            WITH RECURSIVE
              xs(value) AS (
                SELECT ?
                UNION ALL
                SELECT value + 1 FROM xs WHERE value < ?
              ),
              ys(value) AS (
                SELECT ?
                UNION ALL
                SELECT value + 1 FROM ys WHERE value < ?
              )
            INSERT INTO mural_cells (cell_x, cell_y, advertisement_id)
            SELECT xs.value, ys.value, ?
            FROM xs CROSS JOIN ys
          `).bind(
            payment.x,
            payment.x + payment.width - 1,
            payment.y,
            payment.y + payment.height - 1,
            payment.advertisementId,
          ),
          db.prepare(`
            UPDATE payments SET status = 'APPROVED', provider_order_id = ?, raw_reference = ?,
              updated_at = datetime('now') WHERE id = ?
          `).bind(data.id, JSON.stringify({ event, orderId: data.id }), payment.id),
          db.prepare("UPDATE reservations SET status = 'CONVERTED', converted_at = datetime('now') WHERE id = ? AND status = 'ACTIVE'")
            .bind(payment.reservationId),
          db.prepare(`
            UPDATE advertisements SET status = 'PUBLISHED', payment_id = ?, paid_at = datetime('now'),
              published_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND status = 'RESERVED'
          `).bind(payment.id, payment.advertisementId),
        ]);
      } catch (error: unknown) {
        if (await alreadyProcessed(db, eventId)) return Response.json({ ok: true, duplicate: true });
        if (isMuralCellConflict(error)) {
          return queueUnfulfilledRefund({
            db,
            eventId,
            payment,
            orderId: data.id,
            failureCode: "AREA_ALREADY_SOLD",
          });
        }
        throw error;
      }
      return Response.json({ ok: true, published: true });
    }

    return queueUnfulfilledRefund({
      db,
      eventId,
      payment,
      orderId: data.id,
      failureCode: "LATE_PAYMENT_REFUND",
    });
  }

  const stateByEvent: Record<string, string> = {
    pix_gerado: "PENDING",
    checkout_abandonment: "ABANDONED",
    purchase_refused: "REJECTED",
    refund: "REFUNDED",
    chargeback: "CHARGEBACK",
  };
  const nextStatus = stateByEvent[event];
  const statements = [webhookInsert(db, eventId)];
  if (nextStatus && canApplyCaktoStatusEvent(event, payment.paymentStatus)) {
    statements.push(db.prepare(`
      UPDATE payments SET status = ?, provider_order_id = COALESCE(provider_order_id, ?),
        raw_reference = ?, updated_at = datetime('now') WHERE id = ?
    `).bind(nextStatus, data.id, JSON.stringify({ event, orderId: data.id }), payment.id));
    if (event === "refund" || event === "chargeback") {
      statements.push(db.prepare("DELETE FROM mural_cells WHERE advertisement_id = ?")
        .bind(payment.advertisementId));
      statements.push(db.prepare("UPDATE advertisements SET status = 'BLOCKED', updated_at = datetime('now') WHERE id = ?")
        .bind(payment.advertisementId));
    }
  }
  try {
    await db.batch(statements);
  } catch (error: unknown) {
    if (await alreadyProcessed(db, eventId)) return Response.json({ ok: true, duplicate: true });
    throw error;
  }
  return Response.json({ ok: true });
}
