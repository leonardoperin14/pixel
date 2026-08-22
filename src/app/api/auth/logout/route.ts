import {
  destroySession,
  expiredSessionCookie,
} from "@/lib/server/auth";
import { getDatabase } from "@/lib/server/database";

export async function POST(request: Request) {
  const db = await getDatabase();
  if (db) await destroySession(request, db);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": expiredSessionCookie(request) } });
}

