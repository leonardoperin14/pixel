import { getCloudflareContext } from "@opennextjs/cloudflare";
import { Google } from "arctic";

export type GoogleIdentity = {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
};

function usableUrl(value: string | undefined): string | undefined {
  if (!value || /SEU-DOMINIO/i.test(value)) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return url.toString().replace(/\/$/, "");
  } catch {
    return undefined;
  }
}

function firstUsableUrl(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    const url = usableUrl(value);
    if (url) return url;
  }
  return undefined;
}

function isLocalDevelopmentUrl(url: URL): boolean {
  return url.hostname === "localhost"
    || url.hostname === "127.0.0.1"
    || url.hostname === "[::1]";
}

export function resolveGoogleOAuthUrls(input: {
  requestUrl: string;
  configuredAppUrl?: string;
  configuredCallbackUrl?: string;
}): { appUrl: string; callbackUrl: string } {
  const requestUrl = new URL(input.requestUrl);
  if (isLocalDevelopmentUrl(requestUrl)) {
    return {
      appUrl: requestUrl.origin,
      callbackUrl: `${requestUrl.origin}/api/auth/google/callback`,
    };
  }

  const appUrl = firstUsableUrl(input.configuredAppUrl) || requestUrl.origin;
  const callbackUrl = firstUsableUrl(input.configuredCallbackUrl)
    || `${appUrl}/api/auth/google/callback`;
  return { appUrl, callbackUrl };
}

export async function googleOAuth(request: Request): Promise<Google> {
  let cloudflareEnv: Partial<CloudflareEnv> = {};
  try {
    cloudflareEnv = (await getCloudflareContext({ async: true })).env;
  } catch {
    // `next dev` can be started without the OpenNext adapter. Keep local
    // OAuth usable through Next's .env.local fallback in that case.
  }

  const clientId = cloudflareEnv.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
  const clientSecret = cloudflareEnv.GOOGLE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth não configurado.");
  }

  const { callbackUrl } = resolveGoogleOAuthUrls({
    requestUrl: request.url,
    configuredAppUrl: firstUsableUrl(cloudflareEnv.APP_URL, process.env.APP_URL),
    configuredCallbackUrl: firstUsableUrl(cloudflareEnv.GOOGLE_CALLBACK_URL, process.env.GOOGLE_CALLBACK_URL),
  });
  return new Google(clientId, clientSecret, callbackUrl);
}

export async function loadGoogleIdentity(accessToken: string): Promise<GoogleIdentity> {
  const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error("Não foi possível validar a identidade Google.");
  const identity = await response.json() as Partial<GoogleIdentity>;
  if (!identity.sub || !identity.email || identity.email_verified !== true) {
    throw new Error("A conta Google precisa ter um e-mail verificado.");
  }
  return identity as GoogleIdentity;
}
