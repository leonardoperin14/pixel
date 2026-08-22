import { getCloudflareContext } from "@opennextjs/cloudflare";

import { getDatabase } from "@/lib/server/database";

type ImageRouteProps = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: ImageRouteProps) {
  const db = await getDatabase();
  if (!db) return new Response(null, { status: 404 });
  const { id } = await params;
  const advertisement = await db.prepare(`
    SELECT image_key AS imageKey, image_type AS imageType
    FROM advertisements WHERE id = ? AND status IN ('PAID', 'PUBLISHED')
  `).bind(id).first<{ imageKey: string | null; imageType: string | null }>();
  if (!advertisement?.imageKey) return new Response(null, { status: 404 });
  const { env } = await getCloudflareContext({ async: true });
  const object = await env.UPLOADS.get(advertisement.imageKey);
  if (!object) return new Response(null, { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": advertisement.imageType ?? object.httpMetadata?.contentType ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      ETag: object.httpEtag,
    },
  });
}
