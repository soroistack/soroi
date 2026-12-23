import type { ChannelKind } from "~/features/channels/channel-kinds";
import type { ChannelRow } from "~/features/channels/server/schema";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, isNotNull, ne, or, sql } from "drizzle-orm";
import { graph } from "~/features/channels/server/graph";
import { channel } from "~/features/channels/server/schema";
import {
  decryptText,
  encryptText,
} from "~/features/channels/server/token-cipher";
import { ensureInbox } from "~/features/inbox/server/service";

export function channelView(row: ChannelRow) {
  return {
    id: row.id,
    kind: row.kind,
    externalId: row.externalId,
    name: row.name,
    handle: row.handle,
    problem: row.problem,
  };
}

export type ChannelView = ReturnType<typeof channelView>;

export async function listChannels(db: DbOrTx, workspaceId: string) {
  const rows = await db
    .select()
    .from(channel)
    .where(
      and(
        eq(channel.workspaceId, workspaceId),
        isNotNull(channel.tokenEncrypted),
      ),
    )
    .orderBy(asc(channel.createdAt));
  return rows.map(channelView);
}

async function takenByOther(
  db: DbOrTx,
  actor: Actor,
  { kind, externalId, accountId }: ChannelAccount,
) {
  const [other] = await db
    .select({ id: channel.id })
    .from(channel)
    .where(
      and(
        // A Page goes whole, with its Instagram account. The numbers of one WhatsApp Business
        // account may go to different workspaces.
        or(
          and(eq(channel.kind, kind), eq(channel.externalId, externalId)),
          kind === "whatsapp" ? undefined : eq(channel.accountId, accountId),
        ),
        ne(channel.workspaceId, actor.workspaceId),
        isNotNull(channel.tokenEncrypted),
      ),
    );
  return Boolean(other);
}

// One connect or disconnect of an account at a time. Without it a slow disconnect would turn off
// the events of the workspace that connects the account next.
async function lockAccount(tx: DbOrTx, accountId: string) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${accountId}, 11))`,
  );
}

export type ChannelAccount = {
  kind: ChannelKind;
  externalId: string;
  accountId: string;
  name: string;
  handle: string | null;
};

/**
 * Saves the account with its token. An account that another workspace uses is refused.
 * `activate` turns on its events at Meta. When it throws, nothing is saved.
 */
export async function connectChannel(
  db: Db,
  actor: Actor,
  account: ChannelAccount,
  token: string,
  activate: () => Promise<void>,
) {
  return db.transaction(async (tx) => {
    await lockAccount(tx, account.accountId);
    if (await takenByOther(tx, actor, account))
      throw new TRPCError({
        code: "CONFLICT",
        message: `${account.name} is connected to another Soroi workspace. Disconnect it there first.`,
      });
    await activate();
    const inbox = await ensureInbox(tx, actor.workspaceId, null);
    const values = {
      accountId: account.accountId,
      name: account.name,
      handle: account.handle,
      tokenEncrypted: encryptText(token),
      problem: null,
      connectedBy: actor.userId,
    };
    const [row] = await tx
      .insert(channel)
      .values({
        ...values,
        workspaceId: actor.workspaceId,
        inboxId: inbox.id,
        kind: account.kind,
        externalId: account.externalId,
      })
      .onConflictDoUpdate({
        target: [channel.workspaceId, channel.kind, channel.externalId],
        set: values,
      })
      .returning();
    return row!;
  });
}

/** Forgets the token. The conversations stay and continue when the account is connected again. */
export async function disconnectChannel(db: Db, actor: Actor, id: string) {
  const [row] = await db
    .select()
    .from(channel)
    .where(and(eq(channel.id, id), eq(channel.workspaceId, actor.workspaceId)));
  if (!row)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "There is no such channel.",
    });
  if (!row.tokenEncrypted) return;
  const token = decryptText(row.tokenEncrypted);
  await db.transaction(async (tx) => {
    await lockAccount(tx, row.accountId);
    await tx
      .update(channel)
      .set({ tokenEncrypted: null, problem: null })
      .where(eq(channel.id, row.id));
    const [sharing] = await tx
      .select({ id: channel.id })
      .from(channel)
      .where(
        and(
          eq(channel.accountId, row.accountId),
          isNotNull(channel.tokenEncrypted),
        ),
      );
    if (sharing) return;
    // Meta stops sending. A failure does no harm: events for a disconnected account are dropped.
    const stopped = await graph(`${row.accountId}/subscribed_apps`, {
      token,
      method: "DELETE",
    });
    if (!stopped.ok)
      console.error(`Meta still sends events for ${row.kind}`, stopped.error);
  });
}
