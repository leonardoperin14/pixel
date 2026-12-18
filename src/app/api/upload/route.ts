import { getCloudflareContext } from "@opennextjs/cloudflare";

import { getAuthenticatedUser, isSameOriginMutation } from "@/lib/server/auth";
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from "@/lib/config/mural";
import { inspectImage } from "@/lib/domain/image";
import { getDatabase } from "@/lib/server/database";

const extensionByMime: Record<(typeof ALLOWED_IMAGE_TYPES)[number], string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) {
    return Response.json({ error: "Origem da requisição não permitida." }, { status: 403 });
  }
  const db = await getDatabase();
  if (!db) return Response.json({ error: "Upload indisponível neste ambiente." }, { status: 503 });

  const user = await getAuthenticatedUser(request, db);
  if (!user) return Response.json({ error: "Entre na sua conta antes de enviar uma imagem.", code: "unauthorized" }, { status: 401 });

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES + 64 * 1024) {
    return Response.json({ error: "O upload excede o limite permitido." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Envie um formulário multipart válido." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Selecione uma imagem." }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspection = inspectImage(bytes, file.type, file.name);
  if (!inspection.ok) return Response.json({ error: inspection.message, code: "invalid_image" }, { status: 422 });

  let env: CloudflareEnv;
  try {
    ({ env } = await getCloudflareContext({ async: true }));
  } catch {
    return Response.json({ error: "Storage indisponível neste ambiente." }, { status: 503 });
  }
  if (!env.UPLOADS) return Response.json({ error: "Storage não configurado." }, { status: 503 });

  const image = inspection.image;
  const body = image.sanitizedSvg ? new TextEncoder().encode(image.sanitizedSvg) : bytes;
  const sha256 = toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", body)));
  const existing = await db.prepare(`
    SELECT id, object_key AS objectKey, mime_type AS mimeType, width, height, size_bytes AS sizeBytes
    FROM assets WHERE user_id = ? AND sha256 = ?
  `).bind(user.id, sha256).first<{
    id: string; objectKey: string; mimeType: string; width: number; height: number; sizeBytes: number;
  }>();
  if (existing) {
    return Response.json({
      assetId: existing.id,
      sha256,
      reused: true,
      image: {
        key: existing.objectKey,
        mimeType: existing.mimeType,
        width: existing.width,
        height: existing.height,
        sizeBytes: existing.sizeBytes,
      },
    });
  }

  const assetId = crypto.randomUUID();
  const key = `assets/${user.id}/${sha256}.${extensionByMime[image.mimeType]}`;
  await env.UPLOADS.put(key, body, {
    httpMetadata: {
      contentType: image.mimeType,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });
  try {
    await db.prepare(`
      INSERT INTO assets (id, user_id, sha256, object_key, mime_type, width, height, size_bytes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(assetId, user.id, sha256, key, image.mimeType, image.width, image.height, body.byteLength).run();
  } catch (error: unknown) {
    const raced = await db.prepare("SELECT id, object_key AS objectKey FROM assets WHERE user_id = ? AND sha256 = ?")
      .bind(user.id, sha256).first<{ id: string; objectKey: string }>();
    if (!raced) throw error;
    return Response.json({
      assetId: raced.id,
      sha256,
      reused: true,
      image: { key: raced.objectKey, mimeType: image.mimeType, width: image.width, height: image.height, sizeBytes: body.byteLength },
    });
  }

  return Response.json({
    assetId,
    sha256,
    reused: false,
    image: {
      key,
      mimeType: image.mimeType,
      width: image.width,
      height: image.height,
      sizeBytes: body.byteLength,
    },
  }, { status: 201 });
}
