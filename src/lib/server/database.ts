import { getCloudflareContext } from "@opennextjs/cloudflare";

import {
  DEFAULT_PRICING_TIERS,
  DEFAULT_SIZE_DISCOUNTS,
  type PricingTier,
  type SizeDiscountTier,
} from "@/lib/domain/pricing";

export type D1DatabaseBinding = CloudflareEnv["DB"];

export type DatabasePricingRules = {
  pricingTiers: PricingTier[];
  sizeDiscountTiers: SizeDiscountTier[];
};

export type PersistentAdvertisement = {
  id: string;
  slug: string;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  description: string;
  destinationUrl: string;
  imageKey: string | null;
  imageType: string | null;
  displayMode: "NORMAL" | "PIXEL_ART";
  publishedAt: string | null;
  clickCount: number;
  impressionCount: number;
};

type PricingTierRow = {
  id: string;
  min_occupancy: number;
  max_occupancy: number;
  price_per_pixel_cents: number;
  active: number;
  priority: number;
};

type SizeDiscountTierRow = {
  id: string;
  min_pixels: number;
  max_pixels: number | null;
  discount_bps: number;
  active: number;
};

/** Returns the Worker D1 binding, or null when running plain `next dev`. */
export async function getDatabase(): Promise<D1DatabaseBinding | null> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return env?.DB ?? null;
  } catch {
    return null;
  }
}

export function sqliteDate(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

export async function expireReservations(db: D1DatabaseBinding): Promise<void> {
  await db.batch([
    db.prepare(`
      DELETE FROM mural_cells
      WHERE reservation_id IN (
        SELECT id FROM reservations
        WHERE status = 'ACTIVE' AND expires_at <= datetime('now')
      )
    `),
    db.prepare(`
      UPDATE reservations
      SET status = 'EXPIRED'
      WHERE status = 'ACTIVE' AND expires_at <= datetime('now')
    `),
    db.prepare(`
      UPDATE payments SET status = 'EXPIRED', updated_at = datetime('now')
      WHERE status IN ('PENDING', 'ABANDONED') AND expires_at <= datetime('now')
    `),
    db.prepare(`
      UPDATE advertisements
      SET status = 'CANCELLED', updated_at = datetime('now')
      WHERE status = 'RESERVED'
        AND id NOT IN (SELECT advertisement_id FROM reservations WHERE status = 'ACTIVE' AND advertisement_id IS NOT NULL)
    `),
  ]);
}

export async function loadPricingRules(db: D1DatabaseBinding): Promise<DatabasePricingRules> {
  const [pricingResult, discountResult] = await Promise.all([
    db.prepare(`
      SELECT id, min_occupancy, max_occupancy, price_per_pixel_cents, active, priority
      FROM pricing_tiers
      WHERE active = 1
      ORDER BY priority ASC, min_occupancy ASC
    `).all<PricingTierRow>(),
    db.prepare(`
      SELECT id, min_pixels, max_pixels, discount_bps, active
      FROM size_discount_tiers
      WHERE active = 1
      ORDER BY min_pixels ASC
    `).all<SizeDiscountTierRow>(),
  ]);

  return {
    pricingTiers: pricingResult.results.length > 0
      ? pricingResult.results.map((tier: PricingTierRow) => ({
          id: tier.id,
          minOccupancy: tier.min_occupancy,
          maxOccupancy: tier.max_occupancy,
          pricePerPixelCents: tier.price_per_pixel_cents,
          active: tier.active === 1,
          priority: tier.priority,
        }))
      : DEFAULT_PRICING_TIERS,
    sizeDiscountTiers: discountResult.results.length > 0
      ? discountResult.results.map((tier: SizeDiscountTierRow) => ({
          id: tier.id,
          minPixels: tier.min_pixels,
          maxPixels: tier.max_pixels,
          discountBps: tier.discount_bps,
          active: tier.active === 1,
        }))
      : DEFAULT_SIZE_DISCOUNTS,
  };
}

export async function loadPersistentAdvertisements(
  db: D1DatabaseBinding,
): Promise<PersistentAdvertisement[]> {
  const result = await db.prepare(`
    SELECT
      id,
      slug,
      x,
      y,
      width_cells AS width,
      height_cells AS height,
      title,
      description,
      destination_url,
      image_key,
      image_type,
      display_mode,
      published_at,
      click_count,
      impression_count
    FROM advertisements
    WHERE status IN ('PAID', 'PUBLISHED')
    ORDER BY published_at ASC, created_at ASC
  `).all<{
    id: string;
    slug: string;
    x: number;
    y: number;
    width: number;
    height: number;
    title: string;
    description: string;
    destination_url: string;
    image_key: string | null;
    image_type: string | null;
    display_mode: "NORMAL" | "PIXEL_ART";
    published_at: string | null;
    click_count: number;
    impression_count: number;
  }>();

  return result.results.map((ad: {
    id: string;
    slug: string;
    x: number;
    y: number;
    width: number;
    height: number;
    title: string;
    description: string;
    destination_url: string;
    image_key: string | null;
    image_type: string | null;
    display_mode: "NORMAL" | "PIXEL_ART";
    published_at: string | null;
    click_count: number;
    impression_count: number;
  }) => ({
    id: ad.id,
    slug: ad.slug,
    x: ad.x,
    y: ad.y,
    width: ad.width,
    height: ad.height,
    title: ad.title,
    description: ad.description,
    destinationUrl: ad.destination_url,
    imageKey: ad.image_key,
    imageType: ad.image_type,
    displayMode: ad.display_mode,
    publishedAt: ad.published_at,
    clickCount: ad.click_count,
    impressionCount: ad.impression_count,
  }));
}

export async function loadPersistentAdvertisementBySlug(
  db: D1DatabaseBinding,
  slug: string,
): Promise<PersistentAdvertisement | null> {
  const result = await db.prepare(`
    SELECT
      id,
      slug,
      x,
      y,
      width_cells AS width,
      height_cells AS height,
      title,
      description,
      destination_url,
      image_key,
      image_type,
      display_mode,
      published_at,
      click_count,
      impression_count
    FROM advertisements
    WHERE slug = ? AND status IN ('PAID', 'PUBLISHED')
    LIMIT 1
  `).bind(slug).first<{
    id: string;
    slug: string;
    x: number;
    y: number;
    width: number;
    height: number;
    title: string;
    description: string;
    destination_url: string;
    image_key: string | null;
    image_type: string | null;
    display_mode: "NORMAL" | "PIXEL_ART";
    published_at: string | null;
    click_count: number;
    impression_count: number;
  }>();
  if (!result) return null;
  return {
    id: result.id,
    slug: result.slug,
    x: result.x,
    y: result.y,
    width: result.width,
    height: result.height,
    title: result.title,
    description: result.description,
    destinationUrl: result.destination_url,
    imageKey: result.image_key,
    imageType: result.image_type,
    displayMode: result.display_mode,
    publishedAt: result.published_at,
    clickCount: result.click_count,
    impressionCount: result.impression_count,
  };
}
