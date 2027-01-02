import { sql } from "drizzle-orm";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

/** Deletes the API token that an app sends, so signing out in the app ends its access here too. */
export async function signOutApp(request: Request) {
  const current = await auth.withRequest(request).session();
  if (current?.session.method !== "token")
    return Response.json({ error: "Sign in first." }, { status: 401 });
  // The session of a token has the first 16 characters of the token's id.
  await db.execute(
    sql`delete from auth.api_tokens
      where user_id = ${current.user.id} and left(id, 16) = ${current.session.id}`,
  );
  return Response.json({ ok: true });
}
