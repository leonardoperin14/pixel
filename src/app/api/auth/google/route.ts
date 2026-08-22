import { generateCodeVerifier, generateState } from "arctic";

import {
  OAUTH_RETURN_TO_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  sanitizeReturnTo,
  secureCookie,
} from "@/lib/server/auth";
import { googleOAuth } from "@/lib/server/oauth";

export async function GET(request: Request) {
  try {
    const state = generateState();
    const verifier = generateCodeVerifier();
    const returnTo = sanitizeReturnTo(new URL(request.url).searchParams.get("returnTo"));
    const google = await googleOAuth(request);
    const authorizationUrl = google.createAuthorizationURL(
      state,
      verifier,
      ["openid", "email", "profile"],
    );
    const headers = new Headers({ Location: authorizationUrl.toString(), "Cache-Control": "no-store" });
    headers.append("Set-Cookie", secureCookie(request, OAUTH_STATE_COOKIE, state, 600));
    headers.append("Set-Cookie", secureCookie(request, OAUTH_VERIFIER_COOKIE, verifier, 600));
    headers.append("Set-Cookie", secureCookie(request, OAUTH_RETURN_TO_COOKIE, returnTo, 600));
    return new Response(null, { status: 302, headers });
  } catch (error: unknown) {
    console.error(JSON.stringify({ event: "google_oauth_start_failed", error: error instanceof Error ? error.message : "unknown" }));
    return Response.json({ error: "Login com Google indisponível." }, { status: 503 });
  }
}
