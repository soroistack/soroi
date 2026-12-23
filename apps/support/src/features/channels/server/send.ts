import type { ChannelKind } from "~/features/channels/channel-kinds";
import type { GraphError } from "~/features/channels/server/graph";
import type { ChannelRow } from "~/features/channels/server/schema";
import type { ConversationRow } from "~/features/conversations/server/schema";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { CHANNEL_NAMES, replyWindow } from "~/features/channels/channel-kinds";
import { graph } from "~/features/channels/server/graph";
import { channel } from "~/features/channels/server/schema";
import { decryptText } from "~/features/channels/server/token-cipher";
import { env } from "~/platform/env";

/** Meta counts Messenger texts in characters and Instagram texts in bytes, where õ takes two. */
function checkLength(kind: ChannelKind, body: string) {
  if (kind === "messenger" && body.length > 2000)
    refuse(
      `Messenger takes 2000 characters at most. This answer has ${body.length}.`,
    );
  if (kind === "instagram" && Buffer.byteLength(body) > 1000)
    refuse(
      "Instagram takes about 1000 characters at most. Send this answer in two parts.",
    );
}

function refuse(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

/**
 * Sends an answer to the customer and returns the message id at Meta. Throws with a text for the
 * person when the reply time is over, the account is disconnected or Meta refuses the message.
 */
export async function sendToChannel(
  db: DbOrTx,
  row: ConversationRow,
  body: string,
  byAgent: boolean,
) {
  const [account] = row.channelId
    ? await db.select().from(channel).where(eq(channel.id, row.channelId))
    : [];
  if (!account?.tokenEncrypted || !row.customerRef)
    refuse(
      "This account is not connected any more. An admin connects it again in Settings.",
    );
  const name = CHANNEL_NAMES[account.kind];
  const customer = row.customerName ?? "the customer";
  const window = replyWindow(row.lastCustomerMessageAt!, env.META_HUMAN_AGENT);
  const now = new Date();
  if (now >= window.peopleUntil)
    refuse(
      `The time to answer on ${name} is over. It opens again when ${customer} writes.`,
    );
  if (byAgent && now >= window.agentsUntil)
    refuse(
      `Agents can answer on ${name} for 24 hours. Now only a person can answer, in Soroi Support.`,
    );
  checkLength(account.kind, body);

  const sent = await graph<{ message_id: string }>(
    `${account.accountId}/messages`,
    {
      token: decryptText(account.tokenEncrypted),
      method: "POST",
      body: {
        recipient: { id: row.customerRef },
        message: { text: body },
        ...(now < window.agentsUntil
          ? { messaging_type: "RESPONSE" }
          : { messaging_type: "MESSAGE_TAG", tag: "HUMAN_AGENT" }),
      },
    },
  );
  if (sent.ok) {
    if (account.problem)
      await db
        .update(channel)
        .set({ problem: null })
        .where(eq(channel.id, account.id));
    return sent.data.message_id;
  }
  console.error(`Sending on ${account.kind} failed`, sent.error);
  if (sent.error.code === 190) {
    await db
      .update(channel)
      .set({ problem: "Meta ended the access. Connect it again." })
      .where(eq(channel.id, account.id));
  }
  refuse(refusalText(sent.error, account, customer));
}

// Meta's own error texts are for developers. These say what the person can do.
function refusalText(error: GraphError, account: ChannelRow, customer: string) {
  const name = CHANNEL_NAMES[account.kind];
  switch (error.code) {
    case 0:
      return `Meta did not answer. The message may still arrive: look in ${name} before you send it again.`;
    case 190:
      return `Soroi lost its access to ${account.name}. An admin connects it again in Settings.`;
    case 551:
      return `${customer} cannot get messages right now.`;
    case 613:
      return "Too many messages at once. Try again in a minute.";
  }
  switch (error.subcode) {
    case 2018278:
      return `The time to answer on ${name} is over. It opens again when ${customer} writes.`;
    case 2018001:
      return `${customer} cannot get messages right now.`;
    case 2018300:
    case 2534037:
      return "Another app answers this chat now. Take it over in the Page's inbox at Facebook first.";
    case 2534041:
      return "Instagram keeps its messages from Soroi. In the Instagram app, turn on Allow access to messages.";
  }
  return `${name} refused the message: ${error.message}`;
}
