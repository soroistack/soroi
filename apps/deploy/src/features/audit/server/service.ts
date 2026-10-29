import type { AuditListInput } from "~/features/audit/audit";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, sql } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { auditListInput } from "~/features/audit/audit";
import { AuditEvent } from "~/features/audit/server/schema";

export {
  recordEvent,
  recordEvents,
  redactSecrets,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/record-event";
export type {
  AuditActor,
  AuditEventInput,
  AuditSubject,
} from "~/features/audit/server/record-event";

// Newest first. The cursor is the ID of the last event on the previous page.
export async function listAuditEvents(
  db: DbOrTx,
  workspaceId: string,
  filter: AuditListInput,
) {
  const { cursor, limit, type, subjectType, subjectId } =
    auditListInput.parse(filter);
  const rows = await db
    .select({
      id: AuditEvent.id,
      actorType: AuditEvent.actorType,
      actorId: AuditEvent.actorId,
      actorLabel: AuditEvent.actorLabel,
      actorName: user.name,
      type: AuditEvent.type,
      subjectType: AuditEvent.subjectType,
      subjectId: AuditEvent.subjectId,
      subjectLabel: AuditEvent.subjectLabel,
      changes: AuditEvent.changes,
      details: AuditEvent.details,
      createdAt: AuditEvent.createdAt,
    })
    .from(AuditEvent)
    .leftJoin(user, eq(user.id, AuditEvent.actorId))
    .where(
      and(
        eq(AuditEvent.workspaceId, workspaceId),
        type ? eq(AuditEvent.type, type) : undefined,
        subjectType ? eq(AuditEvent.subjectType, subjectType) : undefined,
        subjectId ? eq(AuditEvent.subjectId, subjectId) : undefined,
        cursor
          ? sql`(${AuditEvent.createdAt}, ${AuditEvent.id}) < (select c.created_at, c.id from ${AuditEvent} c where c.id = ${cursor} and c.workspace_id = ${workspaceId})`
          : undefined,
      ),
    )
    .orderBy(desc(AuditEvent.createdAt), desc(AuditEvent.id))
    .limit(limit + 1);
  const items = rows.slice(0, limit);
  return {
    items,
    nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null,
  };
}
