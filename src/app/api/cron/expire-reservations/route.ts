import { getCloudflareContext } from "@opennextjs/cloudflare";

import { constantTimeStringEqual } from "@/lib/server/auth";
import { requestCaktoRefund } from "@/lib/server/cakto";
import { expireReservations, getDatabase } from "@/lib/server/database";

type PendingRefund = {
  paymentId: string;
  reservationId: string;
  advertisementId: string;
  orderId: string;
  failureCode: string;
};

export async function POST(request: Request) {
  let expectedSecret: string | undefined;
  try {
    const { env } = await getCloudflareContext({ async: true });
    expectedSecret = env.CRON_SECRET;
  } catch {
    expectedSecret = undefined;
  }
  expectedSecret ||= process.env.CRON_SECRET;

  const providedSecret = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!expectedSecret || !providedSecret || !constantTimeStringEqual(providedSecret, expectedSecret)) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }

  const db = await getDatabase();
  if (!db) return Response.json({ error: "Banco indisponível." }, { status: 503 });
  await expireReservations(db);

  // Retry a small bounded batch. The webhook makes the first attempt; this
  // job is the durable safety net for transient Cakto failures.
  const pending = await db.prepare(`
    SELECT p.id AS paymentId, p.reservation_id AS reservationId,
      r.advertisement_id AS advertisementId, p.provider_order_id AS orderId,
      p.failure_code AS failureCode
    FROM payments p
    JOIN reservations r ON r.id = p.reservation_id
    WHERE p.provider_order_id IS NOT NULL
      AND (
        (p.status = 'REFUND_PENDING' AND p.refund_requested_at IS NULL
          AND p.failure_code IN ('AREA_ALREADY_SOLD', 'LATE_PAYMENT_REFUND', 'UNSUPPORTED_PAYMENT_METHOD'))
        OR
        (p.status = 'REVIEW_REQUIRED'
          AND p.failure_code IN ('AREA_ALREADY_SOLD_FAILED', 'LATE_PAYMENT_REFUND_FAILED', 'UNSUPPORTED_PAYMENT_METHOD_FAILED'))
      )
    ORDER BY p.updated_at ASC
    LIMIT 3
  `).all<PendingRefund>();

  let refundsRequested = 0;
  for (const payment of pending.results) {
    let refunded = false;
    try {
      refunded = await requestCaktoRefund(payment.orderId);
    } catch {
      refunded = false;
    }
    const resolvedFailureCode = payment.failureCode.replace(/_FAILED$/, "");
    const alertKind = `${resolvedFailureCode}_FAILED`;
    if (!refunded) {
      await db.batch([
        db.prepare(`
          UPDATE payments SET failure_message = ?, updated_at = datetime('now')
          WHERE id = ?
        `).bind("A Cakto ainda não confirmou a solicitação de reembolso.", payment.paymentId),
        db.prepare(`
          INSERT INTO operational_alerts (id, payment_id, kind, message)
          SELECT ?, ?, ?, ?
          WHERE NOT EXISTS (
            SELECT 1 FROM operational_alerts
            WHERE payment_id = ? AND kind = ? AND resolved_at IS NULL
          )
        `).bind(
          crypto.randomUUID(),
          payment.paymentId,
          alertKind,
          `Reembolso automático pendente para o pedido ${payment.orderId}`,
          payment.paymentId,
          alertKind,
        ),
      ]);
      continue;
    }

    await db.batch([
      db.prepare(`
        UPDATE payments SET status = 'REFUND_PENDING', failure_code = ?,
          failure_message = NULL, refund_requested_at = datetime('now'),
          updated_at = datetime('now') WHERE id = ?
      `).bind(resolvedFailureCode, payment.paymentId),
      db.prepare(`
        UPDATE reservations SET status = 'CANCELLED'
        WHERE id = ? AND status IN ('ACTIVE', 'EXPIRED')
      `).bind(payment.reservationId),
      db.prepare(`
        UPDATE advertisements SET status = 'CANCELLED', updated_at = datetime('now')
        WHERE id = ? AND status = 'RESERVED'
      `).bind(payment.advertisementId),
      db.prepare(`
        UPDATE operational_alerts SET resolved_at = datetime('now')
        WHERE payment_id = ? AND kind = ? AND resolved_at IS NULL
      `).bind(payment.paymentId, alertKind),
    ]);
    refundsRequested += 1;
  }

  return Response.json({ ok: true, refundRetries: pending.results.length, refundsRequested });
}
