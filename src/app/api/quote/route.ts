import { z } from "zod";

import {
  GRID_HEIGHT,
  GRID_WIDTH,
  MAX_RESERVATION_SIDE_CELLS,
  MIN_HEIGHT_CELLS,
  MIN_WIDTH_CELLS,
  TOTAL_CELLS,
} from "@/lib/config/mural";
import {
  calculateAdvertisementPrice,
  DEFAULT_PRICING_TIERS,
  DEFAULT_SIZE_DISCOUNTS,
} from "@/lib/domain/pricing";
import { hasOverlap } from "@/lib/domain/overlap";
import { validateCellRect } from "@/lib/domain/geometry";
import { expireReservations, getDatabase, loadPricingRules } from "@/lib/server/database";

type OccupiedGeometry = { x: number; y: number; width: number; height: number };

async function loadPersistentState(): Promise<{
  occupied: OccupiedGeometry[];
  occupiedCells: number;
  pricingTiers: typeof DEFAULT_PRICING_TIERS;
  sizeDiscountTiers: typeof DEFAULT_SIZE_DISCOUNTS;
} | null> {
  const db = await getDatabase();
  if (!db) return null;
  await expireReservations(db);
  const result = await db.prepare(`
    SELECT x, y, width_cells AS width, height_cells AS height
    FROM advertisements
    WHERE status IN ('PAID', 'PUBLISHED')
  `).all<OccupiedGeometry>();
  const rules = await loadPricingRules(db);
  return {
    occupied: result.results,
    occupiedCells: result.results.reduce((total: number, item: OccupiedGeometry) => total + item.width * item.height, 0),
    pricingTiers: rules.pricingTiers,
    sizeDiscountTiers: rules.sizeDiscountTiers,
  };
}

const quoteSchema = z.object({
  x: z.number().int().min(0).max(GRID_WIDTH - 1),
  y: z.number().int().min(0).max(GRID_HEIGHT - 1),
  width: z.number().int().min(MIN_WIDTH_CELLS).max(MAX_RESERVATION_SIDE_CELLS),
  height: z.number().int().min(MIN_HEIGHT_CELLS).max(MAX_RESERVATION_SIDE_CELLS),
}).strict();

export async function POST(request: Request) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400 });
  }

  const result = quoteSchema.safeParse(payload);
  if (!result.success) {
    return Response.json(
      { error: "A área enviada é inválida.", details: result.error.flatten() },
      { status: 400 },
    );
  }

  const rect = result.data;
  const validationError = validateCellRect(rect);
  if (validationError) {
    return Response.json({ error: validationError.message, code: validationError.code }, { status: 422 });
  }

  const persistentState = await loadPersistentState();
  const occupied = persistentState?.occupied ?? [];

  if (hasOverlap(rect, occupied)) {
    return Response.json(
      { error: "Essa área já está ocupada. Escolha outro espaço.", code: "occupied" },
      { status: 409 },
    );
  }

  const quote = calculateAdvertisementPrice({
    area: rect,
    occupiedCells: persistentState?.occupiedCells ?? 0,
    totalCells: TOTAL_CELLS,
    pricingTiers: persistentState?.pricingTiers ?? DEFAULT_PRICING_TIERS,
    sizeDiscountTiers: persistentState?.sizeDiscountTiers ?? DEFAULT_SIZE_DISCOUNTS,
  });

  return Response.json({ quote, source: persistentState ? "d1" : "local" });
}
