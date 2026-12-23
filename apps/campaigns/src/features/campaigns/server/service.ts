import type { ResultGroup } from "~/features/campaigns/campaign-status";
import type { ContentPart } from "~/features/campaigns/content";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { block } from "~/features/blocks/server/schema";
import { RESULT_GROUPS } from "~/features/campaigns/campaign-status";
import { sendProblems } from "~/features/campaigns/problems";
import { campaignMail } from "~/features/campaigns/server/mail";
import { campaign, recipient } from "~/features/campaigns/server/schema";
import { normalizeAddress } from "~/features/contacts/address";
import { countAudience } from "~/features/contacts/server/audience";
import {
  findSender,
  getSettings,
  sendClientOf,
} from "~/features/settings/server/service";

const LIST_LIMIT = 200;
const PEOPLE_LIMIT = 200;

const refuse = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

const countIn = (group: ResultGroup) =>
  sql<number>`count(*) filter (where ${inArray(recipient.status, [...RESULT_GROUPS[group].statuses])})::int`;

const counts = {
  total: sql<number>`count(*)::int`,
  delivered: countIn("delivered"),
  underway: countIn("underway"),
  bounced: countIn("bounced"),
  unsent: countIn("unsent"),
  complained: sql<number>`count(*) filter (where ${recipient.status} = 'complained')::int`,
  unsubscribed: sql<number>`count(${recipient.unsubscribedAt})::int`,
};

export async function listCampaigns(db: DbOrTx, actor: Actor) {
  const rows = await db
    .select({
      id: campaign.id,
      subject: campaign.subject,
      status: campaign.status,
      scheduledAt: campaign.scheduledAt,
      startedAt: campaign.startedAt,
      updatedAt: campaign.updatedAt,
    })
    .from(campaign)
    .where(eq(campaign.workspaceId, actor.workspaceId))
    .orderBy(desc(campaign.updatedAt))
    .limit(LIST_LIMIT);
  const results = await db
    .select({ id: recipient.campaignId, ...counts })
    .from(recipient)
    .where(eq(recipient.workspaceId, actor.workspaceId))
    .groupBy(recipient.campaignId);
  return rows.map((row) => ({
    ...row,
    results: results.find((item) => item.id === row.id) ?? null,
  }));
}

export type CampaignItem = Awaited<ReturnType<typeof listCampaigns>>[number];

async function findCampaign(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .select()
    .from(campaign)
    .where(
      and(eq(campaign.id, id), eq(campaign.workspaceId, actor.workspaceId)),
    );
  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND", message: "No such campaign." });
  }
  return row;
}

export async function getCampaign(db: DbOrTx, actor: Actor, id: string) {
  const row = await findCampaign(db, actor, id);
  const [results] = await db
    .select(counts)
    .from(recipient)
    .where(eq(recipient.campaignId, row.id));
  return {
    id: row.id,
    subject: row.subject,
    previewText: row.previewText,
    parts: row.parts,
    tags: row.tags,
    status: row.status,
    scheduledAt: row.scheduledAt,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    holdUntil:
      row.holdUntil && row.holdUntil > new Date() ? row.holdUntil : null,
    note: row.note,
    results: results!,
  };
}

export type CampaignView = Awaited<ReturnType<typeof getCampaign>>;

export async function createCampaign(db: DbOrTx, actor: Actor) {
  const [row] = await db
    .insert(campaign)
    .values({
      workspaceId: actor.workspaceId,
      createdBy: actor.userId,
      parts: [
        { id: "heading", kind: "heading", text: "" },
        { id: "text", kind: "text", text: "" },
      ],
    })
    .returning({ id: campaign.id });
  return row!;
}

/** Changes a draft. Once a campaign is scheduled or sent, everybody gets the same mail. */
export async function saveCampaign(
  db: DbOrTx,
  actor: Actor,
  id: string,
  input: {
    subject: string;
    previewText: string;
    parts: ContentPart[];
    tags: string[];
  },
) {
  const [row] = await db
    .update(campaign)
    .set({ ...input, updatedAt: new Date() })
    .where(
      and(
        eq(campaign.id, id),
        eq(campaign.workspaceId, actor.workspaceId),
        eq(campaign.status, "draft"),
      ),
    )
    .returning({ id: campaign.id });
  if (!row) throw refuse("Only a draft can be changed.");
}

export async function removeDraft(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .delete(campaign)
    .where(
      and(
        eq(campaign.id, id),
        eq(campaign.workspaceId, actor.workspaceId),
        eq(campaign.status, "draft"),
      ),
    )
    .returning({ id: campaign.id });
  if (!row) throw refuse("Only a draft can be deleted.");
}

/** Hands a draft to the worker, which starts it at that time. Null means now. */
export async function scheduleCampaign(
  db: DbOrTx,
  actor: Actor,
  id: string,
  at: Date | null,
) {
  const row = await findCampaign(db, actor, id);
  const [problem] = sendProblems(row, await getSettings(db, actor));
  if (problem) throw refuse(problem);
  if (at && at.getTime() < Date.now()) throw refuse("That time has passed.");
  const { mailable } = await countAudience(db, actor.workspaceId, row.tags);
  if (!mailable) throw refuse("Nobody in this group gets mail.");
  const [changed] = await db
    .update(campaign)
    .set({
      status: "scheduled",
      scheduledAt: at ?? new Date(),
      updatedAt: new Date(),
    })
    .where(and(eq(campaign.id, row.id), eq(campaign.status, "draft")))
    .returning({ id: campaign.id });
  if (!changed) throw refuse("It is scheduled or sent already.");
}

const MOVES = {
  // Back to a draft.
  unschedule: { from: "scheduled", to: "draft" },
  pause: { from: "sending", to: "paused" },
  resume: { from: "paused", to: "sending" },
} as const;
export type Move = keyof typeof MOVES;

export async function moveCampaign(
  db: DbOrTx,
  actor: Actor,
  id: string,
  move: Move,
) {
  const { from, to } = MOVES[move];
  const [row] = await db
    .update(campaign)
    .set({
      status: to,
      note: "",
      holdUntil: null,
      ...(to === "draft" ? { scheduledAt: null } : {}),
    })
    .where(
      and(
        eq(campaign.id, id),
        eq(campaign.workspaceId, actor.workspaceId),
        eq(campaign.status, from),
      ),
    )
    .returning({ id: campaign.id });
  if (!row) throw refuse("The campaign has moved on. Reload the page.");
}

/** Sends the draft to one address, now. It does not count in any result. */
export async function sendTest(
  db: DbOrTx,
  actor: Actor,
  input: { id: string; to: string; ownAddress: string },
) {
  const row = await findCampaign(db, actor, input.id);
  const sender = await findSender(db, actor.workspaceId);
  const client = sendClientOf(sender);
  if (!client || !sender?.fromAddress)
    throw refuse("Connect Soroi Send and set the sender in Settings first.");
  if (!row.subject.trim()) throw refuse("Write a subject first.");
  const to = normalizeAddress(input.to);
  if (!to) throw refuse("Give one e-mail address, like mari@example.com.");
  if (to !== input.ownAddress.toLowerCase()) {
    const [blocked] = await db
      .select({ id: block.id })
      .from(block)
      .where(
        and(eq(block.workspaceId, actor.workspaceId), eq(block.address, to)),
      );
    if (blocked) throw refuse(`${to} gets no mail from you any more.`);
  }
  const outcome = await client.post(campaignMail(row, sender, to));
  if (outcome.kind !== "accepted")
    throw refuse(`Soroi Send says: ${outcome.message}`);
}

export async function listRecipients(
  db: DbOrTx,
  actor: Actor,
  input: { id: string; group?: ResultGroup | "unsubscribed"; query?: string },
) {
  const text = input.query?.trim().toLowerCase();
  return (
    db
      .select({
        id: recipient.id,
        address: recipient.address,
        status: recipient.status,
        reason: recipient.reason,
        unsubscribedAt: recipient.unsubscribedAt,
      })
      .from(recipient)
      .where(
        and(
          eq(recipient.campaignId, input.id),
          eq(recipient.workspaceId, actor.workspaceId),
          input.group === "unsubscribed"
            ? sql`${recipient.unsubscribedAt} is not null`
            : input.group
              ? inArray(recipient.status, [
                  ...RESULT_GROUPS[input.group].statuses,
                ])
              : undefined,
          text ? sql`position(${text} in ${recipient.address}) > 0` : undefined,
        ),
      )
      // The people whose mail did not arrive come first.
      .orderBy(
        desc(inArray(recipient.status, ["bounced", "complained", "failed"])),
        asc(recipient.address),
      )
      .limit(PEOPLE_LIMIT)
  );
}

export type RecipientItem = Awaited<ReturnType<typeof listRecipients>>[number];
