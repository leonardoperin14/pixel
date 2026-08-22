import {
  CELL_SIZE,
  TOTAL_CELLS,
  TOTAL_PIXELS,
} from "@/lib/config/mural";
import { formatBRL } from "@/lib/domain/money";
import { calculateAdvertisementPrice, DEFAULT_PRICING_TIERS, DEFAULT_SIZE_DISCOUNTS } from "@/lib/domain/pricing";
import {
  expireReservations,
  getDatabase,
  loadPersistentAdvertisements,
  loadPricingRules,
} from "@/lib/server/database";

function pricingCheckpoints(pricingTiers: typeof DEFAULT_PRICING_TIERS) {
  return pricingTiers
    .filter((tier) => tier.active)
    .sort((a, b) => a.minOccupancy - b.minOccupancy)
    .map((tier) => ({
      occupancyStart: tier.minOccupancy,
      pricePerPixelCents: tier.pricePerPixelCents,
    }));
}

export async function GET() {
  const db = await getDatabase();
  if (!db) {
    const occupiedCells = 0;
    const quote = calculateAdvertisementPrice({
      area: { x: 0, y: 0, width: 1, height: 1 },
      occupiedCells,
      totalCells: TOTAL_CELLS,
      pricingTiers: DEFAULT_PRICING_TIERS,
      sizeDiscountTiers: DEFAULT_SIZE_DISCOUNTS,
    });
    return Response.json({
      source: "unavailable",
      stats: {
        occupiedCells,
        occupiedPixels: occupiedCells * CELL_SIZE * CELL_SIZE,
        occupancy: occupiedCells / TOTAL_CELLS,
        remainingPixels: TOTAL_PIXELS - occupiedCells * CELL_SIZE * CELL_SIZE,
        currentPricePerPixelCents: quote.currentPricePerPixelCents,
        currentPricePerPixel: formatBRL(quote.currentPricePerPixelCents),
        nextTier: quote.nextTier,
        amountRaisedCents: 0,
        visitorCount: 0,
        pricingCheckpoints: pricingCheckpoints(DEFAULT_PRICING_TIERS),
      },
      advertisements: [],
    });
  }

  try {
    await expireReservations(db);
    const [advertisements, rules, audience] = await Promise.all([
      loadPersistentAdvertisements(db),
      loadPricingRules(db),
      db.prepare("SELECT COUNT(*) AS visitorCount FROM site_visitors").first<{ visitorCount: number }>(),
    ]);
    const occupiedCells = advertisements.reduce((total, ad) => total + ad.width * ad.height, 0);
    const revenue = await db.prepare(`
      SELECT COALESCE(SUM(quoted_price_cents), 0) AS amountRaisedCents
      FROM advertisements
      WHERE status IN ('PAID', 'PUBLISHED')
    `).first<{ amountRaisedCents: number }>();
    const quote = calculateAdvertisementPrice({
      area: { x: 0, y: 0, width: 1, height: 1 },
      occupiedCells,
      totalCells: TOTAL_CELLS,
      pricingTiers: rules.pricingTiers,
      sizeDiscountTiers: rules.sizeDiscountTiers,
    });
    return Response.json({
      source: "d1",
      stats: {
        occupiedCells,
        occupiedPixels: occupiedCells * CELL_SIZE * CELL_SIZE,
        occupancy: occupiedCells / TOTAL_CELLS,
        remainingPixels: TOTAL_PIXELS - occupiedCells * CELL_SIZE * CELL_SIZE,
        currentPricePerPixelCents: quote.currentPricePerPixelCents,
        currentPricePerPixel: formatBRL(quote.currentPricePerPixelCents),
        nextTier: quote.nextTier,
        amountRaisedCents: revenue?.amountRaisedCents ?? 0,
        visitorCount: Number(audience?.visitorCount ?? 0),
        pricingCheckpoints: pricingCheckpoints(rules.pricingTiers),
      },
      advertisements,
    });
  } catch (error: unknown) {
    console.error(JSON.stringify({ event: "mural_load_failed", error: error instanceof Error ? error.message : "unknown" }));
    return Response.json({ error: "Não foi possível carregar o mural agora." }, { status: 500 });
  }
}
