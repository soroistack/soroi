import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { channel, channelMember } from "~/features/channels/server/schema";
import { attachment } from "~/features/files/server/schema";
import { authMember } from "~/features/members/server/auth-tables";
import { workspaceMembers } from "~/features/members/server/members";
import { mentionLabel } from "~/features/messages/mentions";
import { messagePlainText } from "~/features/messages/message-text";
import { message } from "~/features/messages/server/schema";
import { pushDevice } from "~/features/push/server/schema";
import { env } from "~/platform/env";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
// Expo takes up to 100 messages in one request.
const BATCH = 100;
// A person who reads the message in an open app within this time gets no push for it.
const READ_GRACE_MS = 4000;
const MAX_TEXT = 160;

export function isPushToken(value: string) {
  return /^Expo(nent)?PushToken\[[\w-]{10,64}\]$/.test(value);
}

// A push token moves when someone else signs in on the phone.
export async function registerDevice(
  db: DbOrTx,
  actor: Actor,
  input: { token: string; apiTokenId: string },
) {
  const values = {
    workspaceId: actor.workspaceId,
    userId: actor.userId,
    apiTokenId: input.apiTokenId,
    updatedAt: new Date(),
  };
  await db
    .insert(pushDevice)
    .values({ token: input.token, ...values })
    .onConflictDoUpdate({ target: pushDevice.token, set: values });
}

/** Ends the notices of one sign-in. The phone may not know its push token at that moment. */
export async function removeDevices(
  db: DbOrTx,
  actor: Actor,
  apiTokenId: string,
) {
  await db
    .delete(pushDevice)
    .where(
      and(
        eq(pushDevice.apiTokenId, apiTokenId),
        eq(pushDevice.userId, actor.userId),
      ),
    );
}

type Push = {
  to: string;
  title: string;
  body: string;
  sound: "default";
  priority: "high";
  // The Android notification channel the phone app makes.
  channelId: "messages";
  data: { channelId: string; messageId: string; threadId: string | null };
};

/**
 * The notices of one message: to the people it mentions and the other side of a direct message.
 * Not to people who have read it already, left the workspace, or whose phone is signed out.
 */
export async function messagePushes(
  db: DbOrTx,
  messageId: string,
): Promise<Push[]> {
  const [row] = await db
    .select({ message, room: channel })
    .from(message)
    .innerJoin(channel, eq(channel.id, message.channelId))
    .where(eq(message.id, messageId));
  if (!row || row.message.deletedAt) return [];
  const direct = row.room.kind === "direct";
  const people = direct ? row.message.notify : row.message.mentions;
  const recipients = people.filter((id) => id !== row.message.authorId);
  if (!recipients.length) return [];
  const devices = await db
    .select({ token: pushDevice.token })
    .from(pushDevice)
    .innerJoin(
      authMember,
      and(
        eq(authMember.workspaceId, pushDevice.workspaceId),
        eq(authMember.userId, pushDevice.userId),
      ),
    )
    .leftJoin(
      channelMember,
      and(
        eq(channelMember.channelId, row.room.id),
        eq(channelMember.userId, pushDevice.userId),
      ),
    )
    .where(
      and(
        eq(pushDevice.workspaceId, row.message.workspaceId),
        inArray(pushDevice.userId, recipients),
        sql`coalesce(${channelMember.lastReadSeq}, 0) < ${row.message.seq}`,
        sql`exists (select 1 from auth.api_tokens t
          where t.user_id = ${pushDevice.userId} and left(t.id, 16) = ${pushDevice.apiTokenId}
            and (t.expires_at is null or t.expires_at > now()))`,
      ),
    );
  if (!devices.length) return [];

  const members = await workspaceMembers(db, row.message.workspaceId);
  const nameOf = (id: string) => {
    const member = members.find((item) => item.userId === id);
    return member ? mentionLabel(member) : "Former member";
  };
  const author = row.message.botName ?? nameOf(row.message.authorId);
  const text =
    messagePlainText(row.message.body, nameOf).trim() ||
    (await filesText(db, row.message.id));
  return devices.map((device) => ({
    to: device.token,
    title: direct ? author : `${author} in #${row.room.name}`,
    body: text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text,
    sound: "default",
    priority: "high",
    channelId: "messages",
    data: {
      channelId: row.room.id,
      messageId: row.message.id,
      threadId: row.message.parentId,
    },
  }));
}

async function filesText(db: DbOrTx, messageId: string) {
  const files = await db
    .select({ name: attachment.name })
    .from(attachment)
    .where(eq(attachment.messageId, messageId));
  return files.map((file) => file.name).join(", ");
}

type ExpoTicket = {
  status: "ok" | "error";
  message?: string;
  details?: { error?: string };
};

async function send(db: DbOrTx, pushes: Push[]) {
  const res = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(pushes),
  });
  if (!res.ok) throw new Error(`Expo push answered ${res.status}`);
  const { data } = (await res.json()) as { data: ExpoTicket[] };
  // A phone that deleted the app or turned notices off says so once. Stop sending to it.
  const gone = pushes
    .filter((_, i) => data[i]?.details?.error === "DeviceNotRegistered")
    .map((push) => push.to);
  if (gone.length)
    await db.delete(pushDevice).where(inArray(pushDevice.token, gone));
  // Missing FCM or APNs keys show up here, like "InvalidCredentials".
  for (const { details } of data)
    if (details?.error && details.error !== "DeviceNotRegistered")
      console.error("Expo refused a push", details.error);
}

/** Sends the notices of a saved message after a short wait. Never throws. */
export function notifyPhones(db: DbOrTx, messageId: string) {
  // Tests have no phones to reach.
  if (env.APP_ENV === "test") return;
  setTimeout(() => {
    void messagePushes(db, messageId)
      .then(async (pushes) => {
        for (let at = 0; at < pushes.length; at += BATCH)
          await send(db, pushes.slice(at, at + BATCH));
      })
      .catch((error: unknown) => console.error("Push failed", error));
  }, READ_GRACE_MS).unref();
}
