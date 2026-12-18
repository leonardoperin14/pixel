import { sqliteDate, type D1DatabaseBinding } from "@/lib/server/database";

export const SESSION_COOKIE = "mural_session";
export const OAUTH_STATE_COOKIE = "mural_oauth_state";
export const OAUTH_VERIFIER_COOKIE = "mural_oauth_verifier";
export const OAUTH_RETURN_TO_COOKIE = "mural_oauth_return_to";
export const ANONYMOUS_COOKIE = "mural_anon";
const SESSION_DAYS = 30;
const encoder = new TextEncoder();

export type AuthUser = {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  name: string | null;
  avatarUrl: string | null;
  createdAt: string;
};

type UserRow = {
  id: string;
  email: string;
  email_verified_at: string | null;
  name: string | null;
  avatar_url: string | null;
  created_at: string;
};

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function constantTimeStringEqual(received: string, expected: string): boolean {
  const left = encoder.encode(received);
  const right = encoder.encode(expected);
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

export function sanitizeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  try {
    const parsed = new URL(value, "https://mural.internal");
    if (parsed.origin !== "https://mural.internal") return "/";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return bytesToBase64Url(new Uint8Array(digest));
}

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

/** Reject browser-initiated cross-site mutations while keeping server-to-server calls usable. */
export function isSameOriginMutation(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;

  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function createSession(db: D1DatabaseBinding, userId: string): Promise<{ token: string; expiresAt: string }> {
  const token = bytesToBase64Url(randomBytes(32));
  const expiresAtDate = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const expiresAt = sqliteDate(expiresAtDate);
  await db.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await hashSessionToken(token), userId, expiresAt).run();
  return { token, expiresAt };
}

export async function getAuthenticatedUser(request: Request, db: D1DatabaseBinding): Promise<AuthUser | null> {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await hashSessionToken(token);
  const row = await db.prepare(`
    SELECT u.id, u.email, u.email_verified_at, u.name, u.avatar_url, u.created_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.id = ? AND s.expires_at > datetime('now')
  `).bind(tokenHash).first<UserRow>();
  if (!row) {
    await db.prepare("DELETE FROM sessions WHERE id = ?").bind(tokenHash).run();
    return null;
  }
  return {
    id: row.id,
    email: row.email,
    emailVerifiedAt: row.email_verified_at,
    name: row.name,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
  };
}

export async function destroySession(request: Request, db: D1DatabaseBinding): Promise<void> {
  const token = getCookie(request, SESSION_COOKIE);
  if (token) await db.prepare("DELETE FROM sessions WHERE id = ?").bind(await hashSessionToken(token)).run();
}

export function secureCookie(request: Request, name: string, value: string, maxAgeSeconds: number): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; SameSite=Lax${secure}`;
}

export function sessionCookie(token: string, request: Request, maxAgeSeconds = SESSION_DAYS * 24 * 60 * 60): string {
  return secureCookie(request, SESSION_COOKIE, token, maxAgeSeconds);
}

export function expiredSessionCookie(request: Request): string {
  return sessionCookie("", request, 0);
}

export function anonymousSessionCookie(value: string, request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${ANONYMOUS_COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}`;
}
