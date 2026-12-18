import {
  destroySession,
  expiredSessionCookie,
  isSameOriginMutation,
} from "@/lib/server/auth";
import { getDatabase } from "@/lib/server/database";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) {
    return Response.json({ error: "Origem da requisição não permitida." }, { status: 403 });
  }
  const db = await getDatabase();
  if (db) await destroySession(request, db);
  return Response.json({ ok: true }, { headers: {
    "Cache-Control": "no-store",
    "Set-Cookie": expiredSessionCookie(request),
  } });
}
