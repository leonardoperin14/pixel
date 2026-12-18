import { getAuthenticatedUser } from "@/lib/server/auth";
import { getDatabase } from "@/lib/server/database";

export async function GET(request: Request) {
  const db = await getDatabase();
  if (!db) {
    return Response.json({ user: null, source: "local" }, { headers: { "Cache-Control": "no-store" } });
  }

  const user = await getAuthenticatedUser(request, db);
  return Response.json({ user }, { headers: { "Cache-Control": "no-store" } });
}
