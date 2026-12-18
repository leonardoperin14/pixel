import { getCloudflareContext } from "@opennextjs/cloudflare";

import { getDatabase } from "@/lib/server/database";

type ImageRouteProps = { params: Promise<{ id: string }> };

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&apos;",
  })[character] ?? character);
}

function placeholderSvg(title: string): string {
  const initials = title.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "AD";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="#eeecff"/><path d="M0 0h500v500H0zM500 500h500v500H500z" fill="#dcd8ff"/><text x="500" y="535" text-anchor="middle" font-family="Arial,sans-serif" font-size="260" font-weight="700" fill="#4f479f">${escapeXml(initials)}</text></svg>`;
}

export async function GET(_request: Request, { params }: ImageRouteProps) {
  const db = await getDatabase();
  if (!db) return new Response(null, { status: 404 });
  const { id } = await params;
  const advertisement = await db.prepare(`
    SELECT image_key AS imageKey, image_type AS imageType, title
    FROM advertisements WHERE id = ? AND status IN ('PAID', 'PUBLISHED')
  `).bind(id).first<{ imageKey: string | null; imageType: string | null; title: string }>();
  if (!advertisement) return new Response(null, { status: 404 });
  if (!advertisement.imageKey) {
    return new Response(placeholderSvg(advertisement.title), {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  }
  const { env } = await getCloudflareContext({ async: true });
  const object = await env.UPLOADS.get(advertisement.imageKey);
  if (!object) return new Response(null, { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": advertisement.imageType ?? object.httpMetadata?.contentType ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      ETag: object.httpEtag,
    },
  });
}
