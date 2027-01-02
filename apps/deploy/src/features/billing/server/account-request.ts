import type { BillingPurpose } from "@soroi/suite/billing";
import type { DbOrTx } from "~/platform/db";
import { readBillingMessage } from "@soroi/suite/billing";
import { z } from "zod/v4";
import { workspaceAccess } from "~/features/workspaces/server/service";
import { canManageWorkspace } from "~/features/workspaces/workspaces";

export interface AccountRequestDeps {
  db: DbOrTx;
  secret: string;
  now?: Date;
}

const person = z.object({ userId: z.uuid(), workspaceId: z.uuid() });

export function answerAccount(status: number, body: unknown) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export async function readManagerRequest(
  request: Request,
  purpose: BillingPurpose,
  deps: AccountRequestDeps,
) {
  const refuse = (status: number, error: string) => ({
    ok: false as const,
    response: answerAccount(status, { error }),
  });
  if (!deps.secret) return refuse(503, "not_configured");
  const message = readBillingMessage(
    deps.secret,
    purpose,
    "deploy",
    await request.text(),
    deps.now,
  );
  const asked = person.safeParse(message?.data);
  if (!message || !asked.success) return refuse(401, "invalid_message");
  const { userId, workspaceId } = asked.data;
  const access = await workspaceAccess(deps.db, userId, workspaceId);
  if (!access.ok) {
    return refuse(access.reason === "not_enabled" ? 404 : 403, access.reason);
  }
  if (!canManageWorkspace(access.role)) return refuse(403, "not_manager");
  return { ok: true as const, workspaceId, data: message.data };
}
