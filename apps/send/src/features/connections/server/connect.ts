import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { relayClaimsFromRequest, relayRefused } from "@soroi/mcp";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { listDomains } from "~/features/domains/server/service";
import { createKey } from "~/features/keys/server/service";
import { isAdminRole } from "~/features/members/roles";
import { memberRole } from "~/features/members/server/members";
import { webhook } from "~/features/webhooks/server/schema";
import { createWebhook } from "~/features/webhooks/server/service";
import { WEBHOOK_EVENTS } from "~/features/webhooks/webhook-events";
import { db as defaultDb } from "~/platform/db";
import { env } from "~/platform/env";

const connectSchema = z.object({
  url: z.url().max(2_000),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1),
});

async function adminOf(request: Request, db: Db) {
  const claims = relayClaimsFromRequest(request, env.AUTH_SECRET, "send");
  if (!claims || claims.access !== "write") return null;
  const { userId, workspaceId, clientName } = claims;
  if (!isAdminRole(await memberRole(db, workspaceId, userId))) return null;
  const actor: Actor = { userId, workspaceId, isAdmin: true };
  return { actor, clientName };
}

export async function handleConnectedDomains(
  request: Request,
  db: Db = defaultDb,
) {
  const admin = await adminOf(request, db);
  if (!admin) return relayRefused();
  const domains = await listDomains(db, admin.actor);
  return Response.json({
    domains: domains
      .filter((item) => item.confirmedAt)
      .map((item) => item.name),
  });
}

export async function handleConnect(request: Request, db: Db = defaultDb) {
  const admin = await adminOf(request, db);
  if (!admin) return relayRefused();
  const input = connectSchema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json(
      { message: "Give a URL and events." },
      { status: 422 },
    );
  const { actor, clientName } = admin;
  const sameUrl = and(
    eq(webhook.workspaceId, actor.workspaceId),
    eq(webhook.url, input.data.url),
  );
  try {
    return await db.transaction(async (tx) => {
      await tx.delete(webhook).where(sameUrl);
      await createWebhook(tx, actor, input.data);
      const [hook] = await tx
        .select({ secret: webhook.secret })
        .from(webhook)
        .where(sameUrl);
      const { key } = await createKey(tx, actor, {
        name: clientName,
        access: "full",
      });
      return Response.json({ key, webhookSecret: hook!.secret });
    });
  } catch (error) {
    if (!(error instanceof TRPCError)) throw error;
    return Response.json({ message: error.message }, { status: 400 });
  }
}
