import {
  constantTimeStringEqual,
  createSession,
  getCookie,
  OAUTH_RETURN_TO_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  sanitizeReturnTo,
  secureCookie,
  sessionCookie,
} from "@/lib/server/auth";
import { getDatabase } from "@/lib/server/database";
import { googleOAuth, loadGoogleIdentity } from "@/lib/server/oauth";

function errorRedirect(request: Request, code: string): Response {
  const url = new URL("/login", request.url);
  url.searchParams.set("error", code);
  return Response.redirect(url, 302);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expectedState = getCookie(request, OAUTH_STATE_COOKIE);
  const verifier = getCookie(request, OAUTH_VERIFIER_COOKIE);
  if (!code || !state || !expectedState || !verifier || !constantTimeStringEqual(state, expectedState)) {
    return errorRedirect(request, "invalid_state");
  }

  const db = await getDatabase();
  if (!db) return errorRedirect(request, "database_unavailable");

  try {
    const tokens = await (await googleOAuth(request)).validateAuthorizationCode(code, verifier);
    const identity = await loadGoogleIdentity(tokens.accessToken());
    const normalizedEmail = identity.email.trim().toLowerCase();
    const existingBySub = await db.prepare("SELECT id FROM users WHERE google_sub = ?")
      .bind(identity.sub).first<{ id: string }>();
    const existingByEmail = await db.prepare("SELECT id, google_sub FROM users WHERE email = ?")
      .bind(normalizedEmail).first<{ id: string; google_sub: string | null }>();
    if (existingByEmail?.google_sub && existingByEmail.google_sub !== identity.sub) {
      return errorRedirect(request, "account_conflict");
    }

    const userId = existingBySub?.id ?? existingByEmail?.id ?? crypto.randomUUID();
    if (existingBySub || existingByEmail) {
      await db.prepare(`
        UPDATE users SET google_sub = ?, email = ?, email_verified_at = COALESCE(email_verified_at, datetime('now')),
          name = ?, avatar_url = ?, updated_at = datetime('now') WHERE id = ?
      `).bind(identity.sub, normalizedEmail, identity.name ?? null, identity.picture ?? null, userId).run();
    } else {
      await db.prepare(`
        INSERT INTO users (id, email, password_hash, email_verified_at, google_sub, name, avatar_url)
        VALUES (?, ?, 'oauth-only', datetime('now'), ?, ?, ?)
      `).bind(userId, normalizedEmail, identity.sub, identity.name ?? null, identity.picture ?? null).run();
    }

    const session = await createSession(db, userId);
    const returnTo = sanitizeReturnTo(getCookie(request, OAUTH_RETURN_TO_COOKIE));
    const headers = new Headers({ Location: new URL(returnTo, request.url).toString(), "Cache-Control": "no-store" });
    headers.append("Set-Cookie", sessionCookie(session.token, request));
    headers.append("Set-Cookie", secureCookie(request, OAUTH_STATE_COOKIE, "", 0));
    headers.append("Set-Cookie", secureCookie(request, OAUTH_VERIFIER_COOKIE, "", 0));
    headers.append("Set-Cookie", secureCookie(request, OAUTH_RETURN_TO_COOKIE, "", 0));
    return new Response(null, { status: 302, headers });
  } catch (error: unknown) {
    console.error(JSON.stringify({ event: "google_oauth_callback_failed", error: error instanceof Error ? error.message : "unknown" }));
    return errorRedirect(request, error instanceof Error && /verificado/.test(error.message) ? "email_not_verified" : "oauth_failed");
  }
}
