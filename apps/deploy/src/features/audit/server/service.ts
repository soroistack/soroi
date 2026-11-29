import type {
  AuditListInput,
  PlatformAuditListInput,
} from "~/features/audit/audit";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, sql } from "drizzle-orm";
import { getUsers } from "~/features/accounts/server/service";
import { auditListInput, platformAuditListInput } from "~/features/audit/audit";
import { AuditEvent } from "~/features/audit/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";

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
      type: AuditEvent.type,
      subjectType: AuditEvent.subjectType,
      subjectId: AuditEvent.subjectId,
      subjectLabel: AuditEvent.subjectLabel,
      changes: AuditEvent.changes,
      details: AuditEvent.details,
      createdAt: AuditEvent.createdAt,
    })
    .from(AuditEvent)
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
  const page = rows.slice(0, limit);
  // Names come from Soroi Account, so a renamed person shows their current name.
  const people = await getUsers(
    page.flatMap((row) => (row.actorId ? [row.actorId] : [])),
  );
  const items = page.map((row) => ({
    ...row,
    actorName: row.actorId ? (people.get(row.actorId)?.name ?? null) : null,
  }));
  return {
    items,
    nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null,
  };
}

// Superadmin only: events of every workspace and of the platform, newest first.
// IP and user agent stay out. Details were stripped of secrets when the event was recorded.
export async function listPlatformAuditEvents(
  db: DbOrTx,
  filter: PlatformAuditListInput,
) {
  const { cursor, limit, workspaceId, actorType, type } =
    platformAuditListInput.parse(filter);
  const rows = await db
    .select({
      id: AuditEvent.id,
      workspaceId: AuditEvent.workspaceId,
      workspaceName: Workspace.name,
      actorType: AuditEvent.actorType,
      actorLabel: AuditEvent.actorLabel,
      type: AuditEvent.type,
      subjectType: AuditEvent.subjectType,
      subjectId: AuditEvent.subjectId,
      subjectLabel: AuditEvent.subjectLabel,
      details: AuditEvent.details,
      createdAt: AuditEvent.createdAt,
    })
    .from(AuditEvent)
    .leftJoin(Workspace, eq(Workspace.id, AuditEvent.workspaceId))
    .where(
      and(
        workspaceId ? eq(AuditEvent.workspaceId, workspaceId) : undefined,
        actorType ? eq(AuditEvent.actorType, actorType) : undefined,
        type ? eq(AuditEvent.type, type) : undefined,
        cursor
          ? sql`(${AuditEvent.createdAt}, ${AuditEvent.id}) < (select c.created_at, c.id from ${AuditEvent} c where c.id = ${cursor})`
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
