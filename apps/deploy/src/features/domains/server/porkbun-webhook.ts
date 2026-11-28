import type { DomainDeps } from "~/features/domains/server/domain-deps";
import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import {
  DomainRegistration,
  RegistrarWebhookEvent,
} from "~/features/domains/server/schema";
import { findRegistrationByName } from "~/features/domains/server/service";
import { completeTransferFromWebhook } from "~/features/domains/server/transfer";
import { parsePorkbunEvent } from "~/providers/porkbun/webhook-event";
import { verifyPorkbunSignature } from "~/providers/porkbun/webhook-signature";

export interface WebhookAnswer {
  status: number;
  body: { ok: boolean; message?: string };
}

// Verifies the signature over the raw body before parsing. Duplicate deliveries do nothing.
// Registrations and renewals move the expiry date forward. A completed transfer finishes the
// pending transfer order. Dokkr sends its own reminders, so
// "expiring" events are only recorded.
export async function handlePorkbunWebhook(
  db: DbOrTx,
  request: {
    rawBody: string;
    signature: string | null;
    timestamp: string | null;
  },
  deps: DomainDeps,
): Promise<WebhookAnswer> {
  const { porkbunWebhookSecret } = await deps.config();
  if (!porkbunWebhookSecret) {
    return { status: 404, body: { ok: false, message: "Not configured." } };
  }
  const verified = verifyPorkbunSignature({
    rawBody: request.rawBody,
    signature: request.signature,
    timestamp: request.timestamp,
    secret: porkbunWebhookSecret,
    nowMs: deps.now().getTime(),
  });
  if (!verified) {
    return { status: 401, body: { ok: false, message: "Bad signature." } };
  }
  const event = parsePorkbunEvent(request.rawBody);
  if (!event)
    return { status: 400, body: { ok: false, message: "Bad payload." } };

  const inserted = await db
    .insert(RegistrarWebhookEvent)
    .values({ id: event.id, registrar: "porkbun", type: event.type })
    .onConflictDoNothing()
    .returning({ id: RegistrarWebhookEvent.id });
  if (inserted.length === 0)
    return { status: 200, body: { ok: true, message: "Duplicate." } };
  if (event.kind === "other") return { status: 200, body: { ok: true } };

  if (event.kind === "transfer_completed") {
    const finished = await completeTransferFromWebhook(db, event.domain, deps);
    if (finished) return { status: 200, body: { ok: true } };
  }

  const registration = await findRegistrationByName(db, event.domain);
  if (registration?.registrar !== "porkbun") {
    return { status: 200, body: { ok: true, message: "Unknown domain." } };
  }
  if (
    (event.kind === "registered" ||
      event.kind === "renewed" ||
      event.kind === "expiring") &&
    event.expiresAt &&
    event.expiresAt.getTime() > registration.expiresAt.getTime()
  ) {
    await db
      .update(DomainRegistration)
      .set({
        expiresAt: event.expiresAt,
        status:
          registration.status === "expired" ? "active" : registration.status,
      })
      .where(eq(DomainRegistration.id, registration.id));
  }
  await recordEvent(db, {
    workspaceId: registration.workspaceId,
    actor: SYSTEM_AUDIT_ACTOR,
    type: "domain.registrar_event",
    subject: { type: "domain", id: registration.id, label: registration.name },
    details: {
      registrar: "porkbun",
      event: event.type,
      ...(event.kind === "expiring"
        ? { daysToExpire: event.daysToExpire }
        : {}),
    },
  });
  return { status: 200, body: { ok: true } };
}
