import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { pushDevice } from "~/features/push/server/schema";
import { question } from "~/features/questions/server/schema";
import { env } from "~/platform/env";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export function isPushToken(value: string) {
  return /^Expo(nent)?PushToken\[[\w-]{10,64}\]$/.test(value);
}

// A phone gets notices for one person in one workspace. A token moves when someone else signs in on it.
export async function registerDevice(db: DbOrTx, actor: Actor, token: string) {
  if (!isPushToken(token)) return;
  await db
    .insert(pushDevice)
    .values({ token, workspaceId: actor.workspaceId, userId: actor.userId })
    .onConflictDoUpdate({
      target: pushDevice.token,
      set: {
        workspaceId: actor.workspaceId,
        userId: actor.userId,
        updatedAt: sql`now()`,
      },
    });
}

export async function removeDevice(db: DbOrTx, actor: Actor, token: string) {
  await db
    .delete(pushDevice)
    .where(
      and(eq(pushDevice.token, token), eq(pushDevice.userId, actor.userId)),
    );
}

type ExpoTicket = { status: "ok" | "error"; details?: { error?: string } };

async function send(
  db: DbOrTx,
  messages: { to: string; title: string; body: string; data: object }[],
) {
  if (!messages.length) return;
  const res = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(messages),
  });
  if (!res.ok) {
    console.error(`Expo push answered ${res.status}`);
    return;
  }
  const body = (await res.json().catch(() => null)) as {
    data?: ExpoTicket[];
  } | null;
  // A phone that uninstalled the app or turned notices off says so once. Stop sending to it.
  const gone = messages
    .filter((_, i) => body?.data?.[i]?.details?.error === "DeviceNotRegistered")
    .map((message) => message.to);
  if (gone.length) {
    await db.delete(pushDevice).where(inArray(pushDevice.token, gone));
  }
}

// The notices for a new message in a question: to the person when an admin writes,
// to the admin who asked when the person answers. Never to the writer.
export async function questionPushes(
  db: DbOrTx,
  actor: Actor,
  questionId: string,
  text: string,
) {
  const [row] = await db
    .select({ personId: question.personId, askedBy: question.askedBy })
    .from(question)
    .where(eq(question.id, questionId));
  if (!row) return [];
  const people = [row.personId, row.askedBy].filter(
    (id) => id !== actor.userId,
  );
  if (!people.length) return [];
  const devices = await db
    .select({ token: pushDevice.token, userId: pushDevice.userId })
    .from(pushDevice)
    .where(
      and(
        eq(pushDevice.workspaceId, actor.workspaceId),
        inArray(pushDevice.userId, people),
        ne(pushDevice.userId, actor.userId),
      ),
    );
  return devices.map((device) => ({
    to: device.token,
    title:
      device.userId === row.personId
        ? "Question about your hours"
        : "New answer about hours",
    body: text.length > 160 ? `${text.slice(0, 157)}…` : text,
    data: { questionId },
  }));
}

/** Sends the notices of a new question message after it is saved. Never throws. */
export function notifyQuestion(
  db: DbOrTx,
  actor: Actor,
  questionId: string,
  text: string,
) {
  // Tests and local servers have no phones to reach.
  if (env.APP_ENV === "test") return;
  void questionPushes(db, actor, questionId, text)
    .then((messages) => send(db, messages))
    .catch((error: unknown) => console.error("Push failed", error));
}
