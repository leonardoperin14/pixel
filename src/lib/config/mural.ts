export const MURAL_WIDTH = 1000;
export const MURAL_HEIGHT = 1000;
export const CELL_SIZE = 10;
export const GRID_WIDTH = MURAL_WIDTH / CELL_SIZE;
export const GRID_HEIGHT = MURAL_HEIGHT / CELL_SIZE;
export const TOTAL_PIXELS = MURAL_WIDTH * MURAL_HEIGHT;
export const TOTAL_CELLS = GRID_WIDTH * GRID_HEIGHT;

export const MIN_WIDTH_CELLS = 1;
export const MIN_HEIGHT_CELLS = 1;
// This is a product-size limit, not an anti-locking mechanism. Purchase
// intents never occupy cells before payment approval.
export const MAX_RESERVATION_SIDE_CELLS = 20;

export const RESERVATION_MINUTES = 30;

export const CURRENCY = "BRL";
export const CURRENCY_LOCALE = "pt-BR";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
] as const;

export const CLICK_DEDUP_SECONDS = 30;
export const IMPRESSION_DEDUP_SECONDS = 60 * 60;

export const ACCOUNT_PAYMENT_MIN_AGE_MINUTES = 2;
export const NEW_ACCOUNT_RESERVATION_HOURLY_CAP = 3;
export const NEW_ACCOUNT_HOURS = 24;

export type AdvertisementStatus =
  | "DRAFT"
  | "RESERVED"
  | "PAID"
  | "PUBLISHED"
  | "BLOCKED"
  | "CANCELLED";

export type ReservationStatus = "ACTIVE" | "EXPIRED" | "CONVERTED" | "CANCELLED";

export type PaymentStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED"
  | "REFUNDED"
  | "ABANDONED"
  | "REFUND_PENDING"
  | "CHARGEBACK"
  | "REVIEW_REQUIRED";

export type DisplayMode = "NORMAL" | "PIXEL_ART";

export const OCCUPYING_AD_STATUSES: AdvertisementStatus[] = ["PAID", "PUBLISHED"];
export const BLOCKING_AD_STATUSES: AdvertisementStatus[] = [
  "RESERVED",
  "PAID",
  "PUBLISHED",
];
