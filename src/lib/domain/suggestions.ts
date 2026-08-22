import { GRID_HEIGHT, GRID_WIDTH, MIN_HEIGHT_CELLS, MIN_WIDTH_CELLS } from "@/lib/config/mural";
import type { CellRect } from "@/lib/domain/geometry";
import { validateCellRect } from "@/lib/domain/geometry";
import { hasOverlap } from "@/lib/domain/overlap";
import {
  calculateAdvertisementPrice,
  type PriceQuote,
  type PricingTier,
  type SizeDiscountTier,
} from "@/lib/domain/pricing";

export type AreaSuggestion = {
  label: string;
  rect: CellRect;
  quote: PriceQuote;
};

function tryRect(
  rect: CellRect,
  occupied: CellRect[],
  occupiedCells: number,
  totalCells: number,
  pricingTiers: PricingTier[],
  sizeDiscountTiers: SizeDiscountTier[],
): AreaSuggestion | null {
  if (validateCellRect(rect)) return null;
  if (hasOverlap(rect, occupied)) return null;
  const quote = calculateAdvertisementPrice({
    area: rect,
    occupiedCells,
    totalCells,
    pricingTiers,
    sizeDiscountTiers,
  });
  return {
    label: `${rect.width * 10} × ${rect.height * 10}`,
    rect,
    quote,
  };
}

export function suggestLargerAreas(
  current: CellRect,
  occupied: CellRect[],
  occupiedCells: number,
  totalCells: number,
  pricingTiers: PricingTier[],
  sizeDiscountTiers: SizeDiscountTier[],
): AreaSuggestion[] {
  const candidates: CellRect[] = [
    { ...current, width: current.width * 2 },
    { ...current, height: current.height * 2 },
    { ...current, width: current.width * 2, height: current.height * 2 },
    {
      ...current,
      width: Math.max(current.width, MIN_WIDTH_CELLS + 2),
      height: Math.max(current.height, MIN_HEIGHT_CELLS + 2),
    },
  ].filter(
    (rect) =>
      rect.x + rect.width <= GRID_WIDTH &&
      rect.y + rect.height <= GRID_HEIGHT &&
      (rect.width !== current.width || rect.height !== current.height),
  );

  const seen = new Set<string>();
  const out: AreaSuggestion[] = [];
  for (const rect of candidates) {
    const key = `${rect.x}:${rect.y}:${rect.width}:${rect.height}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const suggestion = tryRect(
      rect,
      occupied,
      occupiedCells,
      totalCells,
      pricingTiers,
      sizeDiscountTiers,
    );
    if (suggestion) out.push(suggestion);
  }
  return out.slice(0, 3);
}

export function areaLooksSmallForContent(rect: CellRect, hasLongCopy: boolean): boolean {
  const pixels = rect.width * rect.height * 100;
  if (pixels < 900) return true;
  if (hasLongCopy && pixels < 1600) return true;
  return false;
}
