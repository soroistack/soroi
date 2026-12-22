import type {
  AuditActorType,
  AuditChanges,
  AuditDetails,
  AuditEventType,
  AuditSubjectType,
  JsonValue,
} from "~/features/audit/audit";
import type { DbOrTx } from "~/platform/db";
import { AuditEvent } from "~/features/audit/server/schema";
import { sendSecurityAlerts } from "~/features/audit/server/security-alerts";

export interface AuditActor {
  type: AuditActorType;
  id: string | null;
  label: string | null;
}

export interface AuditSubject {
  type: AuditSubjectType;
  id: string | null;
  label: string;
}

export interface AuditEventInput {
  workspaceId: string | null;
  actor: AuditActor;
  type: AuditEventType;
  subject: AuditSubject;
  changes?: AuditChanges | null;
  details?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
}

export const SYSTEM_AUDIT_ACTOR: AuditActor = {
  type: "system",
  id: null,
  label: null,
};

const SECRET_KEYS = new Set([
  "authorization",
  "cookie",
  "setcookie",
  "ciphertext",
  "credentials",
]);
const SECRET_KEY_SUFFIXES = [
  "token",
  "password",
  "passwd",
  "secret",
  "apikey",
  "privatekey",
  "passphrase",
  "cipherpass",
];

// Matches "hetznerToken", "root_password", "apiKey", "encryptedToken". Keeps IDs such as "tokenId".
export function isSecretKey(key: string) {
  const normalized = key.toLowerCase().replace(/[-_\s]/g, "");
  return (
    SECRET_KEYS.has(normalized) ||
    normalized.startsWith("encrypted") ||
    SECRET_KEY_SUFFIXES.some((suffix) => normalized.endsWith(suffix))
  );
}

const MAX_DEPTH = 8;

// Returns a JSON copy of the value without secret keys. Audit events and stored results go through this.
export function redactSecrets(value: unknown, depth = 0): JsonValue {
  if (value === null || value === undefined) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (depth >= MAX_DEPTH) return null;
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1));
  }
  if (typeof value === "object") {
    const result: Record<string, JsonValue> = {};
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined || typeof item === "function") continue;
      if (isSecretKey(key)) continue;
      result[key] = redactSecrets(item, depth + 1);
    }
    return result;
  }
  return null;
}

function redactDetails(details: Record<string, unknown>): AuditDetails {
  const redacted = redactSecrets(details);
  return redacted !== null &&
    typeof redacted === "object" &&
    !Array.isArray(redacted)
    ? redacted
    : {};
}

function redactChanges(changes: AuditChanges): AuditChanges {
  return Object.fromEntries(
    Object.entries(changes).filter(([field]) => !isSecretKey(field)),
  );
}

export async function recordEvents(db: DbOrTx, events: AuditEventInput[]) {
  if (events.length === 0) return;
  const rows = events.map((event) => ({
    workspaceId: event.workspaceId,
    actorType: event.actor.type,
    actorId: event.actor.id,
    actorLabel: event.actor.label?.slice(0, 256) ?? null,
    type: event.type,
    subjectType: event.subject.type,
    subjectId: event.subject.id,
    subjectLabel: event.subject.label.slice(0, 512),
    changes:
      event.changes && Object.keys(event.changes).length > 0
        ? redactChanges(event.changes)
        : null,
    details: event.details ? redactDetails(event.details) : null,
    ip: event.ip ?? null,
    userAgent: event.userAgent?.slice(0, 512) ?? null,
  }));
  await db.insert(AuditEvent).values(rows);
  sendSecurityAlerts(rows);
}

export function recordEvent(db: DbOrTx, event: AuditEventInput) {
  return recordEvents(db, [event]);
}
