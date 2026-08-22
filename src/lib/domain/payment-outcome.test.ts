import { describe, expect, it } from "vitest";

import {
  caktoIdempotencyKey,
  caktoWebhookEventId,
  canApplyCaktoStatusEvent,
  isMuralCellConflict,
  moneyValueToCents,
  validateCaktoOffer,
  validateCaktoApproval,
} from "@/lib/domain/payment-outcome";

describe("Cakto payment guards", () => {
  it("uses stable keys for checkout and webhook retries", () => {
    expect(caktoIdempotencyKey("reservation-1")).toBe(caktoIdempotencyKey("reservation-1"));
    expect(caktoWebhookEventId("purchase_approved", "order-1")).toBe("purchase_approved:order-1");
  });

  it("accepts only the frozen product, offer and amount", () => {
    const valid = {
      expectedProductId: "product-1",
      receivedProductId: "product-1",
      expectedOfferId: "offer-1",
      receivedOfferId: "offer-1",
      expectedAmountCents: 12_345,
      receivedAmountCents: 12_345,
      receivedPaymentMethod: "pix",
      receivedOrderStatus: "paid",
    };
    expect(validateCaktoApproval(valid)).toBe(true);
    expect(validateCaktoApproval({ ...valid, receivedAmountCents: 12_344 })).toBe(false);
    expect(validateCaktoApproval({ ...valid, receivedOfferId: "offer-2" })).toBe(false);
    expect(validateCaktoApproval({ ...valid, receivedProductId: "product-2" })).toBe(false);
    expect(validateCaktoApproval({ ...valid, receivedPaymentMethod: "credit_card" })).toBe(false);
    expect(validateCaktoApproval({ ...valid, receivedOrderStatus: "waiting_payment" })).toBe(false);
  });

  it("distinguishes a sold mural cell from unrelated database conflicts", () => {
    expect(isMuralCellConflict(new Error("UNIQUE constraint failed: mural_cells.cell_x, mural_cells.cell_y"))).toBe(true);
    expect(isMuralCellConflict(new Error("UNIQUE constraint failed: payments.idempotency_key"))).toBe(false);
    expect(isMuralCellConflict("mural_cells UNIQUE")).toBe(false);
  });

  it("normalizes Cakto monetary values without trusting float equality", () => {
    expect(moneyValueToCents(20)).toBe(2_000);
    expect(moneyValueToCents("123.45")).toBe(12_345);
    expect(moneyValueToCents("invalid")).toBeNull();
  });

  it("accepts only the exact server-created single-payment offer", () => {
    const expected = {
      expectedName: "Mural · compra intent-1",
      expectedProductId: "product-1",
      expectedAmountCents: 12_345,
      received: {
        name: "Mural · compra intent-1",
        product: "product-1",
        price: 123.45,
        units: 1,
        status: "active",
        type: "unique",
      },
    };
    expect(validateCaktoOffer(expected)).toBe(true);
    expect(validateCaktoOffer({ ...expected, received: { ...expected.received, price: 1 } })).toBe(false);
    expect(validateCaktoOffer({ ...expected, received: { ...expected.received, product: "other" } })).toBe(false);
    expect(validateCaktoOffer({ ...expected, received: { ...expected.received, type: "subscription" } })).toBe(false);
  });

  it("does not let delayed webhook events reopen a terminal payment", () => {
    expect(canApplyCaktoStatusEvent("pix_gerado", "PENDING")).toBe(true);
    expect(canApplyCaktoStatusEvent("checkout_abandonment", "PENDING")).toBe(true);
    expect(canApplyCaktoStatusEvent("pix_gerado", "EXPIRED")).toBe(false);
    expect(canApplyCaktoStatusEvent("pix_gerado", "CANCELLED")).toBe(false);
    expect(canApplyCaktoStatusEvent("purchase_refused", "APPROVED")).toBe(false);
    expect(canApplyCaktoStatusEvent("refund", "APPROVED")).toBe(true);
    expect(canApplyCaktoStatusEvent("chargeback", "REVIEW_REQUIRED")).toBe(true);
  });
});
