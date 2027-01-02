import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { z } from "zod/v4";
import { syncInput, syncPhone } from "~/features/mobile/server/sync";
import { removeDevice } from "~/features/push/server/service";
import { getQuestion } from "~/features/questions/server/service";
import { actorOf, json } from "~/features/timer-api/server/token-actor";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

// POST /api/mobile/sync { ops, from?, pushToken? }: applies the phone's changes and answers with its data.
export async function postSync(request: Request) {
  const actor = await actorOf(request);
  if (actor instanceof Response) return actor;
  const input = syncInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: "Update the app." }, 400);
  return json(await syncPhone(actor, input.data));
}

// GET /api/mobile/question?id=: one question with its messages, entries and changes. Opening it clears the notice.
export async function getPhoneQuestion(request: Request) {
  const actor = await actorOf(request);
  if (actor instanceof Response) return actor;
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return json({ error: "Question not found." }, 404);
  try {
    return json(await getQuestion(db, actor, id.data));
  } catch (error) {
    if (error instanceof TRPCError && error.code === "NOT_FOUND") {
      return json({ error: error.message }, 404);
    }
    throw error;
  }
}

// POST /api/mobile/signout { pushToken? }: the phone or desktop app signs out. The phone stops getting
// notices, and the app's token is deleted.
export async function postSignOut(request: Request) {
  const actor = await actorOf(request);
  if (actor instanceof Response) return actor;
  const body = (await request.json().catch(() => null)) as {
    pushToken?: unknown;
  } | null;
  if (typeof body?.pushToken === "string") {
    await removeDevice(db, actor, body.pushToken);
  }
  const current = await auth.withRequest(request).session();
  if (current?.session.method === "token") {
    // The session of a token has the first 16 characters of the token's id.
    await db.execute(
      sql`delete from auth.api_tokens
        where user_id = ${current.user.id} and left(id, 16) = ${current.session.id}`,
    );
  }
  return json({ ok: true });
}
