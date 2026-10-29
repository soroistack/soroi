import { z } from "zod/v4";

export const AUDIT_ACTOR_TYPES = [
  "user",
  "mcp",
  "assistant",
  "system",
  "operator",
] as const;

export const AUDIT_EVENT_TYPES = [
  "operation.planned",
  "operation.approved",
  "operation.rejected",
  "operation.executed",
  "operation.failed",
  "workspace.suspended",
  "workspace.reactivated",
  "project.added",
  "project.updated",
  "project.token_replaced",
] as const;

export const AUDIT_SUBJECT_TYPES = ["workspace", "project"] as const;

export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];
export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[number];
export type AuditSubjectType = (typeof AUDIT_SUBJECT_TYPES)[number];

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type AuditValue = string | number | boolean | null;

export type AuditChanges = Record<string, { from: AuditValue; to: AuditValue }>;

export type AuditDetails = Record<string, JsonValue>;

export const auditListInput = z.object({
  cursor: z.uuid().nullish(),
  limit: z.number().int().min(1).max(100).default(50),
  type: z.enum(AUDIT_EVENT_TYPES).optional(),
  subjectType: z.enum(AUDIT_SUBJECT_TYPES).optional(),
  subjectId: z.string().min(1).optional(),
});

export type AuditListInput = z.input<typeof auditListInput>;
