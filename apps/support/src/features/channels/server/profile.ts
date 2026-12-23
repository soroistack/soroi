import type { ReceivedMessage } from "~/features/channels/server/receive";
import type { ChannelRow } from "~/features/channels/server/schema";
import type { Db } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { graph } from "~/features/channels/server/graph";
import { decryptText } from "~/features/channels/server/token-cipher";
import { conversation } from "~/features/conversations/server/schema";
import { notify } from "~/features/conversations/server/service";

type Profile = {
  first_name?: string;
  last_name?: string;
  name?: string;
  username?: string;
  profile_pic?: string;
};

/**
 * Reads the customer's name and picture from Meta when a conversation starts. Without the
 * permission Meta gives an empty answer, and the customer stays nameless.
 */
export async function updateProfile(
  db: Db,
  account: ChannelRow,
  { row, created }: ReceivedMessage,
) {
  // WhatsApp sends the name with every message and has no pictures.
  if (!created || account.kind === "whatsapp") return row;
  if (!account.tokenEncrypted || !row.customerRef) return row;
  const found = await graph<Profile>(row.customerRef, {
    token: decryptText(account.tokenEncrypted),
    query: {
      fields:
        account.kind === "instagram"
          ? "name,username,profile_pic"
          : "first_name,last_name,profile_pic",
    },
    timeoutMs: 4000,
  });
  if (!found.ok) {
    console.error("The customer's profile did not load", found.error);
    return row;
  }
  const { first_name, last_name, username, profile_pic } = found.data;
  const name =
    found.data.name || [first_name, last_name].filter(Boolean).join(" ");
  if (!name && !username && !profile_pic) return row;
  const rows = await db
    .update(conversation)
    .set({
      customerName: name || undefined,
      customerHandle: username ? `@${username}` : undefined,
      customerAvatarUrl: profile_pic || undefined,
    })
    .where(
      and(
        eq(conversation.channelId, account.id),
        eq(conversation.customerRef, row.customerRef),
      ),
    )
    .returning();
  const updated = rows.find((item) => item.id === row.id) ?? row;
  notify(updated, "conversation");
  return updated;
}
