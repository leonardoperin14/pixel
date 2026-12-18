import { getCloudflareContext } from "@opennextjs/cloudflare";
import { z } from "zod";

import { constantTimeStringEqual } from "@/lib/server/auth";
import {
  canApplyCaktoStatusEvent,
  caktoWebhookEventId,
} from "@/lib/domain/payment-outcome";
import { processCaktoApproval } from "@/lib/server/cakto-approval";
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
  if (event === "purchase_approved") {
    return processCaktoApproval({
      db,
      eventId,
      orderId: data.id,
      offerId: data.offer.id,
      expectedProductId: productId,
    });
  }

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
