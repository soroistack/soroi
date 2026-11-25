import type {
  AuditEventType,
  AuditListInput,
  AuditSubjectType,
  JsonValue,
} from "~/features/audit/audit";

export type AuditFilter = Pick<
  AuditListInput,
  "type" | "subjectType" | "subjectId"
>;

export const AUDIT_PAGE_SIZE = 30;

// Labels that read better than the generated ones.
const EVENT_LABELS: Partial<Record<AuditEventType, string>> = {
  "operation.planned": "Planned",
  "operation.approved": "Approved",
  "operation.rejected": "Rejected",
  "operation.executed": "Executed",
  "operation.failed": "Failed",
  "patch.applied": "Patch applied",
  "patch.failed": "Patch failed",
};

const SUBJECT_LABELS: Partial<Record<AuditSubjectType, string>> = {
  floating_ip: "Floating IP",
  primary_ip: "Primary IP",
  ssh_key: "SSH key",
  zone: "DNS zone",
};

// "billing.card_added" becomes "Billing card added".
function humanize(value: string) {
  const words = value.replace(/[._]/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function eventLabel(type: AuditEventType) {
  return EVENT_LABELS[type] ?? humanize(type);
}

export function subjectLabel(type: AuditSubjectType) {
  return SUBJECT_LABELS[type] ?? humanize(type);
}

export function formatAuditValue(value: JsonValue): string {
  if (value === null) return "none";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
