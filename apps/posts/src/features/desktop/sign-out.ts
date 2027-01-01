import { sql } from "drizzle-orm";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

export async function signOutApp(request: Request) {
  const current = await auth.withRequest(request).session();
  if (current?.session.method !== "token")
    return Response.json({ error: "Sign in first." }, { status: 401 });
  await db.execute(
    sql`delete from auth.api_tokens
      where user_id = ${current.user.id} and left(id, 16) = ${current.session.id}`,
  );
  return Response.json({ ok: true });
}
