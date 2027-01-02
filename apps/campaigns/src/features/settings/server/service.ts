import type { SenderRow } from "~/features/settings/server/schema";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { normalizeAddress } from "~/features/contacts/address";
import { createSendClient } from "~/features/sending/server/send-client";
import { decrypt, encrypt } from "~/features/settings/server/encryption";
import { sender } from "~/features/settings/server/schema";
import {
  confirmedDomains,
  connectToSend,
} from "~/features/settings/server/send-account";
import { requireAdmin } from "~/platform/actor";
import { env } from "~/platform/env";

export async function findSender(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select()
    .from(sender)
    .where(eq(sender.workspaceId, workspaceId));
  return row ?? null;
}

export async function getSettings(db: DbOrTx, actor: Actor) {
  const row = await findSender(db, actor.workspaceId);
  return {
    connected: Boolean(row?.sendKey && row.webhookSecret),
    fromName: row?.fromName ?? "",
    fromAddress: row?.fromAddress ?? "",
    replyTo: row?.replyTo ?? "",
    postalAddress: row?.postalAddress ?? "",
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

async function connection(actor: Actor, row: SenderRow | null) {
  const client = sendClientOf(row);
  if (row?.webhookSecret && client && !(await client.problem())) return {};
  const { key, webhookSecret } = await connectToSend(actor);
  return { sendKey: encrypt(key), webhookSecret: encrypt(webhookSecret) };
}

export async function saveSender(
  db: DbOrTx,
  actor: Actor,
  input: {
    fromName: string;
    fromAddress: string;
    replyTo: string;
    postalAddress: string;
  },
) {
  requireAdmin(actor);
  const refuse = (message: string) =>
    new TRPCError({ code: "BAD_REQUEST", message });
  const fromAddress = normalizeAddress(input.fromAddress);
  const replyTo = input.replyTo.trim() ? normalizeAddress(input.replyTo) : "";
  if (!fromAddress || replyTo === null)
    throw refuse("Give an e-mail address, like news@example.com.");
  const domain = fromAddress.split("@")[1]!;
  if (!(await confirmedDomains(actor)).includes(domain))
    throw refuse(`Add ${domain} to Soroi Send and confirm it there first.`);
  const values = {
    ...input,
    fromAddress,
    replyTo,
    ...(await connection(actor, await findSender(db, actor.workspaceId))),
  };
  await db
    .insert(sender)
    .values({ workspaceId: actor.workspaceId, ...values })
    .onConflictDoUpdate({ target: sender.workspaceId, set: values });
}
