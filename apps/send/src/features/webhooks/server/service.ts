import type { WebhookEvent } from "~/features/webhooks/webhook-events";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  newSigningSecret,
  receiverUrlProblem,
} from "~/features/webhooks/server/deliver";
import { webhook, webhookDelivery } from "~/features/webhooks/server/schema";
import { requireAdmin } from "~/platform/actor";

const MAX_WEBHOOKS = 10;

/** The webhooks with their latest delivery. Only admins get the signing secret. */
export async function listWebhooks(db: DbOrTx, actor: Actor) {
  const hooks = await db
    .select()
    .from(webhook)
    .where(eq(webhook.workspaceId, actor.workspaceId))
    .orderBy(desc(webhook.createdAt));
  const latest = hooks.length
    ? await db
        .selectDistinctOn([webhookDelivery.webhookId], {
          webhookId: webhookDelivery.webhookId,
          eventType: webhookDelivery.eventType,
          state: webhookDelivery.state,
          attempts: webhookDelivery.attempts,
          lastError: webhookDelivery.lastError,
          createdAt: webhookDelivery.createdAt,
        })
        .from(webhookDelivery)
        .where(
          inArray(
            webhookDelivery.webhookId,
            hooks.map((hook) => hook.id),
          ),
        )
        .orderBy(webhookDelivery.webhookId, desc(webhookDelivery.createdAt))
    : [];
  return hooks.map((hook) => ({
    id: hook.id,
    url: hook.url,
    events: hook.events,
    createdAt: hook.createdAt,
    secret: actor.isAdmin ? hook.secret : null,
    latest: latest.find((item) => item.webhookId === hook.id) ?? null,
  }));
}

export type WebhookView = Awaited<ReturnType<typeof listWebhooks>>[number];

export async function createWebhook(
  db: DbOrTx,
  actor: Actor,
  input: { url: string; events: WebhookEvent[] },
) {
  requireAdmin(actor);
  const problem = receiverUrlProblem(input.url);
  if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem });
  if ((await listWebhooks(db, actor)).length >= MAX_WEBHOOKS) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A workspace has at most ${MAX_WEBHOOKS} webhooks.`,
    });
  }
  await db.insert(webhook).values({
    workspaceId: actor.workspaceId,
    url: input.url,
    events: input.events,
    secret: newSigningSecret(),
    createdBy: actor.userId,
  });
}

export async function removeWebhook(db: DbOrTx, actor: Actor, id: string) {
  requireAdmin(actor);
  await db
    .delete(webhook)
    .where(and(eq(webhook.id, id), eq(webhook.workspaceId, actor.workspaceId)));
}
