export function caktoIdempotencyKey(reservationId: string): string {
  return `cakto-reservation-${reservationId}`;
}

export function caktoWebhookEventId(event: string, orderId: string): string {
  return `${event}:${orderId}`;
}

export function isMuralCellConflict(error: unknown): boolean {
  return error instanceof Error
    && /mural_cells.*UNIQUE|UNIQUE constraint failed: mural_cells/i.test(error.message);
}

export function moneyValueToCents(value: number | string | undefined): number | null {
  if (value === undefined || value === "") return null;
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return Math.round(numeric * 100);
}

export function validateCaktoOffer(input: {
  expectedName: string;
  expectedProductId: string;
  expectedAmountCents: number;
  received: {
    name?: string;
    product?: string;
    price?: number | string;
    units?: number;
    status?: string;
    type?: string;
  };
}): boolean {
  return input.received.name === input.expectedName
    && input.received.product === input.expectedProductId
    && moneyValueToCents(input.received.price) === input.expectedAmountCents
    && input.received.units === 1
    && input.received.status === "active"
    && input.received.type === "unique";
}

export function validateCaktoApproval(input: {
  expectedProductId: string | undefined;
  receivedProductId: string | undefined;
  expectedOfferId: string;
  receivedOfferId: string;
  expectedAmountCents: number;
  receivedAmountCents: number;
  receivedPaymentMethod: string | undefined;
  receivedOrderStatus: string | undefined;
}): boolean {
  return Boolean(input.expectedProductId)
    && input.expectedProductId === input.receivedProductId
    && input.expectedOfferId === input.receivedOfferId
    && input.expectedAmountCents === input.receivedAmountCents
    && input.receivedPaymentMethod === "pix"
    && input.receivedOrderStatus === "paid";
}

export function canApplyCaktoStatusEvent(event: string, currentStatus: string): boolean {
  const allowedCurrentStatuses: Record<string, string[]> = {
    pix_gerado: ["PENDING"],
    checkout_abandonment: ["PENDING"],
    purchase_refused: ["PENDING"],
    refund: ["APPROVED", "REFUND_PENDING", "REVIEW_REQUIRED"],
    chargeback: ["APPROVED", "REFUND_PENDING", "REVIEW_REQUIRED"],
  };
  return allowedCurrentStatuses[event]?.includes(currentStatus) ?? false;
}
