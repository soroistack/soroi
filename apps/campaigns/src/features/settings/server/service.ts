import type { SenderRow } from "~/features/settings/server/schema";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { normalizeAddress } from "~/features/contacts/address";
import { createSendClient } from "~/features/sending/server/send-client";
import { decrypt, encrypt } from "~/features/settings/server/encryption";
import { sender } from "~/features/settings/server/schema";
import { requireAdmin } from "~/platform/actor";
import { env } from "~/platform/env";

export async function findSender(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select()
    .from(sender)
    .where(eq(sender.workspaceId, workspaceId));
  return row ?? null;
}

/** The sender as the pages see it. The secrets never leave the server. */
export async function getSettings(db: DbOrTx, actor: Actor) {
  const row = await findSender(db, actor.workspaceId);
  return {
    connected: Boolean(row?.sendKey && row.webhookSecret),
    eventsUrl: `${env.BASE_URL}/api/send/events/${actor.workspaceId}`,
    fromName: row?.fromName ?? "",
    fromAddress: row?.fromAddress ?? "",
    replyTo: row?.replyTo ?? "",
    postalAddress: row?.postalAddress ?? "",
    accent: row?.accent ?? "#1f6f54",
  };
}

export type Settings = Awaited<ReturnType<typeof getSettings>>;

export function sendClientOf(row: SenderRow | null) {
  if (!row?.sendKey) return null;
  return createSendClient({
    apiKey: decrypt(row.sendKey),
    url: env.SEND_API_URL,
  });
}

export async function connectSend(
  db: DbOrTx,
  actor: Actor,
  input: { apiKey: string; webhookSecret: string },
) {
  requireAdmin(actor);
  const apiKey = input.apiKey.trim();
  const problem = await createSendClient({
    apiKey,
    url: env.SEND_API_URL,
  }).problem();
  if (problem) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Soroi Send says: ${problem}`,
    });
  }
  const secrets = {
    sendKey: encrypt(apiKey),
    webhookSecret: encrypt(input.webhookSecret.trim()),
  };
  await db
    .insert(sender)
    .values({ workspaceId: actor.workspaceId, ...secrets })
    .onConflictDoUpdate({ target: sender.workspaceId, set: secrets });
}

export async function saveSender(
  db: DbOrTx,
  actor: Actor,
  input: {
    fromName: string;
    fromAddress: string;
    replyTo: string;
    postalAddress: string;
    accent: string;
  },
) {
  requireAdmin(actor);
  const fromAddress = normalizeAddress(input.fromAddress);
  const replyTo = input.replyTo.trim() ? normalizeAddress(input.replyTo) : "";
  if (!fromAddress || replyTo === null) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Give an e-mail address, like uudised@example.com.",
    });
  }
  const values = { ...input, fromAddress, replyTo };
  await db
    .insert(sender)
    .values({ workspaceId: actor.workspaceId, ...values })
    .onConflictDoUpdate({ target: sender.workspaceId, set: values });
}
