import { NEW_ACCOUNT_HOURS } from "@/lib/config/mural";

const HOUR_MS = 60 * 60 * 1000;

/** D1 datetime('now') is UTC and has the `YYYY-MM-DD HH:mm:ss` shape. */
export function isNewAccount(createdAt: string, now = Date.now()): boolean {
  const normalized = createdAt.includes("T") ? createdAt : `${createdAt.replace(" ", "T")}Z`;
  const createdAtMs = Date.parse(normalized);
  if (!Number.isFinite(createdAtMs)) return false;
  const ageMs = now - createdAtMs;
  return ageMs >= 0 && ageMs < NEW_ACCOUNT_HOURS * HOUR_MS;
}
