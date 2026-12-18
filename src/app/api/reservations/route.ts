import { z } from "zod";
import { getCloudflareContext } from "@opennextjs/cloudflare";

import {
  GRID_HEIGHT,
  GRID_WIDTH,
  MAX_RESERVATION_SIDE_CELLS,
  MIN_HEIGHT_CELLS,
  MIN_WIDTH_CELLS,
  NEW_ACCOUNT_RESERVATION_HOURLY_CAP,
  RESERVATION_MINUTES,
  TOTAL_CELLS,
} from "@/lib/config/mural";
import { isNewAccount } from "@/lib/domain/anti-abuse";
import { getAuthenticatedUser, isSameOriginMutation } from "@/lib/server/auth";
import {
  expireReservations,
  getDatabase,
  loadPricingRules,
  sqliteDate,
  type D1DatabaseBinding,
} from "@/lib/server/database";
import { calculateAdvertisementPrice } from "@/lib/domain/pricing";
import { hasOverlap } from "@/lib/domain/overlap";
import { validateCellRect, type CellRect } from "@/lib/domain/geometry";
import { slugify } from "@/lib/domain/slug";
import { validateDestinationUrl } from "@/lib/domain/url";

const reservationSchema = z.object({
  x: z.number().int().min(0).max(GRID_WIDTH - 1),
  y: z.number().int().min(0).max(GRID_HEIGHT - 1),
  width: z.number().int().min(MIN_WIDTH_CELLS).max(MAX_RESERVATION_SIDE_CELLS),
  height: z.number().int().min(MIN_HEIGHT_CELLS).max(MAX_RESERVATION_SIDE_CELLS),
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(180).default(""),
  destinationUrl: z.string().trim().min(1).max(2048),
  assetId: z.string().uuid(),
  imageKey: z.string().trim().max(240).nullable().optional(),
  imageType: z.string().trim().max(80).nullable().optional(),
  displayMode: z.enum(["NORMAL", "PIXEL_ART"]).default("NORMAL"),
  imageWidth: z.number().int().positive().max(20_000).nullable().optional(),
  imageHeight: z.number().int().positive().max(20_000).nullable().optional(),
}).strict();

type OccupiedGeometry = CellRect;

async function loadOccupiedGeometry(db: D1DatabaseBinding): Promise<OccupiedGeometry[]> {
  const result = await db.prepare(`
    SELECT x, y, width_cells AS width, height_cells AS height
    FROM advertisements
    WHERE status IN ('PAID', 'PUBLISHED')
  `).all<OccupiedGeometry>();
  return result.results;
}

async function reservationMinutes(): Promise<number> {
  let configured = Number.NaN;
  try {
    const { env } = await getCloudflareContext({ async: true });
    configured = Number(env.RESERVATION_MINUTES);
  } catch {
    // Plain `next dev` has no Wrangler bindings; use the product default.
  }
  return Number.isFinite(configured) && configured > 0 ? configured : RESERVATION_MINUTES;
}

async function checkNewAccountReservationCap(
  db: D1DatabaseBinding,
  userId: string,
  createdAt: string,
): Promise<Response | null> {
  if (!isNewAccount(createdAt)) return null;
  const recent = await db.prepare(`
    SELECT COUNT(*) AS count
    FROM reservations
    WHERE user_id = ? AND created_at > datetime('now', '-1 hour')
  `).bind(userId).first<{ count: number }>();
  if (Number(recent?.count ?? 0) < NEW_ACCOUNT_RESERVATION_HOURLY_CAP) return null;
  return Response.json(
    {
      error: "Sua conta nova atingiu o limite temporário de compras iniciadas. Tente novamente mais tarde.",
      code: "reservation_rate_limited",
    },
    { status: 429, headers: { "Retry-After": "3600" } },
  );
}

export async function GET(request: Request) {
  const db = await getDatabase();
  const headers = { "Cache-Control": "no-store" };
  if (!db) return Response.json({ reservation: null }, { headers });
  const user = await getAuthenticatedUser(request, db);
  if (!user) return Response.json({ reservation: null }, { status: 401, headers });
  await expireReservations(db);
  const reservation = await db.prepare(`
    SELECT id, advertisement_id AS advertisementId, x, y, width_cells AS width,
      height_cells AS height, expires_at AS expiresAt
    FROM reservations
    WHERE user_id = ? AND status = 'ACTIVE' AND expires_at > datetime('now')
    ORDER BY created_at DESC LIMIT 1
  `).bind(user.id).first<Record<string, unknown>>();
  return Response.json({ reservation }, { headers });
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) {
    return Response.json({ error: "Origem da requisição não permitida." }, { status: 403 });
  }
  const db = await getDatabase();
  if (!db) {
    return Response.json({ error: "Compras indisponíveis neste ambiente." }, { status: 503 });
  }

  const user = await getAuthenticatedUser(request, db);
  if (!user) {
    return Response.json({ error: "Entre na sua conta para comprar um espaço.", code: "unauthorized" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = reservationSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: "Os dados do anúncio ou da área são inválidos.", details: parsed.error.flatten() }, { status: 400 });
  }

  const input = parsed.data;
  const rect: CellRect = { x: input.x, y: input.y, width: input.width, height: input.height };
  const geometryError = validateCellRect(rect);
  if (geometryError) {
    return Response.json({ error: geometryError.message, code: geometryError.code }, { status: 422 });
  }

  const destination = validateDestinationUrl(input.destinationUrl);
  if (!destination.ok) {
    return Response.json({ error: destination.message, code: "invalid_url" }, { status: 422 });
  }

  const asset = await db.prepare(`
    SELECT object_key AS objectKey, mime_type AS mimeType, width, height
    FROM assets WHERE id = ? AND user_id = ?
  `).bind(input.assetId, user.id).first<{ objectKey: string; mimeType: string; width: number; height: number }>();
  if (!asset || (input.imageKey && input.imageKey !== asset.objectKey)) {
    return Response.json({ error: "A imagem não pertence a esta conta." }, { status: 403 });
  }

  try {
    await expireReservations(db);
    const activeReservation = await db.prepare(`
      SELECT id FROM reservations
      WHERE user_id = ? AND status = 'ACTIVE' AND expires_at > datetime('now')
      LIMIT 1
    `).bind(user.id).first<{ id: string }>();
    if (activeReservation) {
      return Response.json({
        error: "Você já possui uma compra em andamento. Continue o checkout ou cancele a compra atual.",
        code: "active_reservation",
        reservationId: activeReservation.id,
      }, { status: 409 });
    }

    const accountLimit = await checkNewAccountReservationCap(db, user.id, user.createdAt);
    if (accountLimit) return accountLimit;

    const occupied = await loadOccupiedGeometry(db);
    if (hasOverlap(rect, occupied)) {
      return Response.json({ error: "Essa área acabou de ser ocupada. Escolha outro espaço.", code: "occupied" }, { status: 409 });
    }

    const rules = await loadPricingRules(db);
    const occupiedCells = occupied.reduce((total, item) => total + item.width * item.height, 0);
    const quote = calculateAdvertisementPrice({
      area: rect,
      occupiedCells,
      totalCells: TOTAL_CELLS,
      pricingTiers: rules.pricingTiers,
      sizeDiscountTiers: rules.sizeDiscountTiers,
    });

    const reservationId = crypto.randomUUID();
    const advertisementId = crypto.randomUUID();
    const slug = `${slugify(input.title)}-${advertisementId.slice(0, 8)}`;
    const expiresAt = new Date(Date.now() + (await reservationMinutes()) * 60_000);
    const expiresAtSql = sqliteDate(expiresAt);

    // This is a purchase intent, not a spatial reservation. It freezes the
    // creative and price, but mural_cells are only claimed after payment.
    await db.batch([
      db.prepare(`
        INSERT INTO advertisements (
          id, user_id, slug, x, y, width_cells, height_cells, title,
          description, destination_url, image_key, image_type, display_mode,
          status, quoted_price_cents, image_width, image_height, asset_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RESERVED', ?, ?, ?, ?)
      `).bind(
        advertisementId,
        user.id,
        slug,
        rect.x,
        rect.y,
        rect.width,
        rect.height,
        input.title,
        input.description,
        destination.url,
        asset.objectKey,
        asset.mimeType,
        input.displayMode,
        quote.finalPriceCents,
        asset.width,
        asset.height,
        input.assetId,
      ),
      db.prepare(`
        INSERT INTO reservations (
          id, user_id, x, y, width_cells, height_cells, quoted_price_cents,
          price_per_pixel_cents, pricing_tier_id, advertisement_id, status, expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
      `).bind(
        reservationId,
        user.id,
        rect.x,
        rect.y,
        rect.width,
        rect.height,
        quote.finalPriceCents,
        quote.currentPricePerPixelCents,
        quote.pricingTierId,
        advertisementId,
        expiresAtSql,
      ),
    ]);

    return Response.json({
      reservation: {
        id: reservationId,
        advertisementId,
        status: "ACTIVE",
        expiresAt: expiresAt.toISOString(),
      },
      quote,
    }, { status: 201 });
  } catch (error: unknown) {
    console.error(JSON.stringify({ event: "reservation_create_failed", userId: user.id, error: error instanceof Error ? error.message : "unknown" }));
    return Response.json({ error: "Não foi possível preparar essa compra agora." }, { status: 500 });
  }
}
