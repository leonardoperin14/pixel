import { CELL_SIZE, TOTAL_PIXELS } from "@/lib/config/mural";
import type { CellRect } from "@/lib/domain/geometry";
import { areaCells, areaPixels } from "@/lib/domain/geometry";
import { toCents } from "@/lib/domain/money";

export type PricingTier = {
  id: string;
  minOccupancy: number;
  maxOccupancy: number;
  pricePerPixelCents: number;
  active: boolean;
  priority: number;
};

export type SizeDiscountTier = {
  id: string;
  minPixels: number;
  maxPixels: number | null;
  discountBps: number;
  active: boolean;
};

export type QuoteInput = {
  area: CellRect;
  occupiedCells: number;
  totalCells: number;
  pricingTiers: PricingTier[];
  sizeDiscountTiers: SizeDiscountTier[];
};

export type NextTierInfo = {
  pricePerPixelCents: number;
  occupancyStart: number;
  pixelsUntil: number;
} | null;

export type PriceQuote = {
  areaPixels: number;
  areaCells: number;
  currentOccupancy: number;
  currentPricePerPixelCents: number;
  pricingTierId: string | null;
  basePriceCents: number;
  sizeDiscountCents: number;
  sizeDiscountBps: number;
  finalPriceCents: number;
  nextTier: NextTierInfo;
  amountUntilNextTier: number | null;
};

export function occupancyRatio(occupiedCells: number, totalCells: number): number {
  if (totalCells <= 0) return 0;
  return occupiedCells / totalCells;
}

export function occupiedPixelsFromCells(occupiedCells: number): number {
  return occupiedCells * CELL_SIZE * CELL_SIZE;
}

export function selectPricingTier(
  occupancy: number,
  tiers: PricingTier[],
): PricingTier | null {
  const active = tiers
    .filter((tier) => tier.active)
    .sort((a, b) => a.priority - b.priority || a.minOccupancy - b.minOccupancy);

  return (
    active.find(
      (tier) => occupancy >= tier.minOccupancy && occupancy < tier.maxOccupancy,
    ) ??
    active.find((tier) => occupancy >= tier.minOccupancy && occupancy <= tier.maxOccupancy) ??
    null
  );
}

export function selectSizeDiscount(
  pixels: number,
  tiers: SizeDiscountTier[],
): SizeDiscountTier | null {
  const active = tiers.filter((tier) => tier.active);
  return (
    active.find((tier) => {
      const underMax = tier.maxPixels === null || pixels < tier.maxPixels;
      return pixels >= tier.minPixels && underMax;
    }) ?? null
  );
}

export function nextPricingTier(
  occupancy: number,
  current: PricingTier | null,
  tiers: PricingTier[],
  totalCells: number,
): NextTierInfo {
  const active = tiers
    .filter((tier) => tier.active)
    .sort((a, b) => a.minOccupancy - b.minOccupancy);

  const next = active.find((tier) => {
    if (current && tier.id === current.id) return false;
    return tier.minOccupancy > occupancy;
  });

  if (!next) return null;

  const cellsUntil = Math.max(
    0,
    Math.ceil(next.minOccupancy * totalCells) - occupancy * totalCells,
  );

  return {
    pricePerPixelCents: next.pricePerPixelCents,
    occupancyStart: next.minOccupancy,
    pixelsUntil: Math.round(cellsUntil) * CELL_SIZE * CELL_SIZE,
  };
}

export function calculateAdvertisementPrice(input: QuoteInput): PriceQuote {
  const pixels = areaPixels(input.area);
  const cells = areaCells(input.area);
  const occupancy = occupancyRatio(input.occupiedCells, input.totalCells);
  const tier = selectPricingTier(occupancy, input.pricingTiers);

  if (!tier) {
    throw new Error("Nenhuma faixa de preço ativa para a ocupação atual.");
  }

  const basePriceCents = pixels * tier.pricePerPixelCents;
  const discountTier = selectSizeDiscount(pixels, input.sizeDiscountTiers);
  const discountBps = discountTier?.discountBps ?? 0;
  const sizeDiscountCents = Math.floor((basePriceCents * discountBps) / 10_000);
  const finalPriceCents = Math.max(1, basePriceCents - sizeDiscountCents);
  const next = nextPricingTier(
    occupancy,
    tier,
    input.pricingTiers,
    input.totalCells,
  );

  return {
    areaPixels: pixels,
    areaCells: cells,
    currentOccupancy: occupancy,
    currentPricePerPixelCents: tier.pricePerPixelCents,
    pricingTierId: tier.id,
    basePriceCents,
    sizeDiscountCents,
    sizeDiscountBps: discountBps,
    finalPriceCents,
    nextTier: next,
    amountUntilNextTier: next?.pixelsUntil ?? null,
  };
}

export const DEFAULT_PRICING_TIERS: PricingTier[] = [
  {
    id: "tier-0",
    minOccupancy: 0,
    maxOccupancy: 0.1,
    pricePerPixelCents: 10,
    active: true,
    priority: 0,
  },
  {
    id: "tier-10",
    minOccupancy: 0.1,
    maxOccupancy: 0.25,
    pricePerPixelCents: 15,
    active: true,
    priority: 1,
  },
  {
    id: "tier-25",
    minOccupancy: 0.25,
    maxOccupancy: 0.5,
    pricePerPixelCents: 20,
    active: true,
    priority: 2,
  },
  {
    id: "tier-50",
    minOccupancy: 0.5,
    maxOccupancy: 0.75,
    pricePerPixelCents: 30,
    active: true,
    priority: 3,
  },
  {
    id: "tier-75",
    minOccupancy: 0.75,
    maxOccupancy: 0.9,
    pricePerPixelCents: 50,
    active: true,
    priority: 4,
  },
  {
    id: "tier-90",
    minOccupancy: 0.9,
    maxOccupancy: 1.0001,
    pricePerPixelCents: 100,
    active: true,
    priority: 5,
  },
];

export const DEFAULT_SIZE_DISCOUNTS: SizeDiscountTier[] = [
  {
    id: "size-small",
    minPixels: 0,
    maxPixels: 800,
    discountBps: 0,
    active: true,
  },
  {
    id: "size-medium",
    minPixels: 800,
    maxPixels: 2500,
    discountBps: 0,
    active: true,
  },
  {
    id: "size-large",
    minPixels: 2500,
    maxPixels: 10000,
    discountBps: 0,
    active: true,
  },
  {
    id: "size-xl",
    minPixels: 10000,
    maxPixels: null,
    discountBps: 0,
    active: true,
  },
];

export function occupancyFromPaidAds(
  ads: Array<{ width: number; height: number }>,
): number {
  return ads.reduce((sum, ad) => sum + ad.width * ad.height, 0);
}

export function pixelsRemaining(occupiedCells: number, totalCells: number): number {
  return (totalCells - occupiedCells) * CELL_SIZE * CELL_SIZE;
}

export { TOTAL_PIXELS, toCents };
