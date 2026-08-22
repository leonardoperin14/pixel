import { CURRENCY, CURRENCY_LOCALE } from "@/lib/config/mural";

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat(CURRENCY_LOCALE, {
    style: "currency",
    currency: CURRENCY,
  }).format(fromCents(cents));
}

export function formatBRLPerPixel(cents: number): string {
  const value = fromCents(cents);
  return new Intl.NumberFormat(CURRENCY_LOCALE, {
    style: "currency",
    currency: CURRENCY,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function amountsMatch(aCents: number, bCents: number): boolean {
  return aCents === bCents;
}
