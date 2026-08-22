import { describe, expect, it } from "vitest";

import {
  calculateAdvertisementPrice,
  DEFAULT_PRICING_TIERS,
  DEFAULT_SIZE_DISCOUNTS,
} from "@/lib/domain/pricing";

describe("calculateAdvertisementPrice", () => {
  it("charges R$ 0.10 per real pixel for the minimum 10x10 area", () => {
    const quote = calculateAdvertisementPrice({
      area: { x: 0, y: 0, width: 1, height: 1 },
      occupiedCells: 0,
      totalCells: 10_000,
      pricingTiers: DEFAULT_PRICING_TIERS,
      sizeDiscountTiers: DEFAULT_SIZE_DISCOUNTS,
    });

    expect(quote.areaPixels).toBe(100);
    expect(quote.currentPricePerPixelCents).toBe(10);
    expect(quote.basePriceCents).toBe(1_000);
    expect(quote.finalPriceCents).toBe(1_000);
  });

  it("moves to the next pricing tier at the configured occupancy boundary", () => {
    const quote = calculateAdvertisementPrice({
      area: { x: 0, y: 0, width: 5, height: 5 },
      occupiedCells: 1_000,
      totalCells: 10_000,
      pricingTiers: DEFAULT_PRICING_TIERS,
      sizeDiscountTiers: DEFAULT_SIZE_DISCOUNTS,
    });

    expect(quote.currentPricePerPixelCents).toBe(15);
    expect(quote.pricingTierId).toBe("tier-10");
  });

  it.each([
    [0, 10],
    [1_000, 15],
    [2_500, 20],
    [5_000, 30],
    [7_500, 50],
    [9_000, 100],
  ])("uses the configured price at %i occupied cells", (occupiedCells, expectedCents) => {
    const quote = calculateAdvertisementPrice({
      area: { x: 0, y: 0, width: 1, height: 1 },
      occupiedCells,
      totalCells: 10_000,
      pricingTiers: DEFAULT_PRICING_TIERS,
      sizeDiscountTiers: DEFAULT_SIZE_DISCOUNTS,
    });

    expect(quote.currentPricePerPixelCents).toBe(expectedCents);
    expect(quote.finalPriceCents).toBe(100 * expectedCents);
    expect(quote.sizeDiscountCents).toBe(0);
  });
});
