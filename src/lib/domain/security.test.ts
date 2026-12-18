import { describe, expect, it } from "vitest";

import { inspectImage } from "@/lib/domain/image";
import { sanitizeSvg } from "@/lib/domain/svg";
import { validateDestinationUrl } from "@/lib/domain/url";
import { constantTimeStringEqual, isSameOriginMutation, sanitizeReturnTo } from "@/lib/server/auth";
import { resolveGoogleOAuthUrls } from "@/lib/server/oauth";

describe("input security rules", () => {
  it("accepts HTTPS and rejects active or insecure redirect targets", () => {
    expect(validateDestinationUrl("https://example.com/path").ok).toBe(true);
    expect(validateDestinationUrl("http://example.com").ok).toBe(false);
    expect(validateDestinationUrl("javascript:alert(1)").ok).toBe(false);
  });

  it("rejects active SVG content instead of rendering it", () => {
    expect(sanitizeSvg('<svg onload="alert(1)"></svg>').ok).toBe(false);
    expect(sanitizeSvg('<svg><script>alert(1)</script></svg>').ok).toBe(false);
    expect(sanitizeSvg('<svg viewBox="0 0 10 20"><rect width="10" height="20" /></svg>').ok).toBe(true);
    expect(sanitizeSvg('<svg><a href="jav&#x61;script:alert(1)"><rect /></a></svg>').ok).toBe(false);
    expect(sanitizeSvg('<svg><image href="/api/private" /></svg>').ok).toBe(false);
    expect(sanitizeSvg('<svg><rect fill="url(#gradient)" /></svg>').ok).toBe(true);
  });

  it("checks image bytes and dimensions rather than trusting a file extension", () => {
    const onePixelPng = Uint8Array.from([
      137, 80, 78, 71, 13, 10, 26, 10,
      0, 0, 0, 13, 73, 72, 68, 82,
      0, 0, 0, 1, 0, 0, 0, 1,
    ]);
    expect(inspectImage(onePixelPng, "image/png", "logo.png")).toMatchObject({
      ok: true,
      image: { mimeType: "image/png", width: 1, height: 1 },
    });
    expect(inspectImage(onePixelPng, "image/jpeg", "logo.jpg").ok).toBe(false);
  });

  it("keeps OAuth return targets on the same origin", () => {
    expect(sanitizeReturnTo("/?buy=1,2,3,3")).toBe("/?buy=1,2,3,3");
    expect(sanitizeReturnTo("https://evil.example/steal")).toBe("/");
    expect(sanitizeReturnTo("//evil.example/steal")).toBe("/");
    expect(sanitizeReturnTo("/\\evil.example")).toBe("/");
  });

  it("compares state and webhook secrets without early byte exits", () => {
    expect(constantTimeStringEqual("same-value", "same-value")).toBe(true);
    expect(constantTimeStringEqual("same-value", "other-value")).toBe(false);
    expect(constantTimeStringEqual("short", "much-longer")).toBe(false);
  });

  it("rejects authenticated mutations coming from another site", () => {
    expect(isSameOriginMutation(new Request("https://example.com/api/upload", {
      method: "POST",
      headers: { Origin: "https://example.com", "Sec-Fetch-Site": "same-origin" },
    }))).toBe(true);
    expect(isSameOriginMutation(new Request("https://example.com/api/upload", {
      method: "POST",
      headers: { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" },
    }))).toBe(false);
  });

  it("keeps Google OAuth callbacks on localhost during development", () => {
    expect(resolveGoogleOAuthUrls({
      requestUrl: "http://localhost:3000/api/auth/google",
      configuredAppUrl: "https://1milhaodepixels.dev",
      configuredCallbackUrl: "https://1milhaodepixels.dev/api/auth/google/callback",
    })).toEqual({
      appUrl: "http://localhost:3000",
      callbackUrl: "http://localhost:3000/api/auth/google/callback",
    });

    expect(resolveGoogleOAuthUrls({
      requestUrl: "https://1milhaodepixels.dev/api/auth/google",
      configuredAppUrl: "https://1milhaodepixels.dev",
      configuredCallbackUrl: "https://1milhaodepixels.dev/api/auth/google/callback",
    }).callbackUrl).toBe("https://1milhaodepixels.dev/api/auth/google/callback");
  });
});
