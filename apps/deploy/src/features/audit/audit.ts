import { z } from "zod/v4";
import { CLOUD_RESOURCE_KINDS } from "~/features/cloud-resources/cloud-resources";

export const AUDIT_ACTOR_TYPES = [
  "user",
  "mcp",
  // Only old events have it: the in-app assistant was removed. Kept so they still render and filter.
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
  "workspace.servers_powered_off",
  "workspace.approval_level_changed",
  "project.added",
  "project.updated",
  "project.token_replaced",
  "backup_box.added",
  "backup_box.updated",
  "backup_account.purged",
  "billing.spend_cap_changed",
  "billing.spend_limits_changed",
  "billing.card_added",
  "billing.card_removed",
  "billing.invoice_paid",
  "billing.invoice_failed",
  "billing.quota_override_changed",
  "billing.unpaid_stage_changed",
  "billing.business_details_changed",
  "agent.connected",
  "agent.disconnected",
  "agent.reconnected",
  "agent.unexpected_ip",
  "server.ssh_login",
  "server.security_files_changed",
  "offsite.copies_failed",
  "database.available",
  "database.degraded",
  "database.failed",
  "database.credentials_revealed",
  "database.test_restore_passed",
  "database.test_restore_failed",
  "database.backups_purged",
  "app.deploy_token_created",
  "app.ci_token_created",
  "app.ci_token_apps_changed",
  "app.ci_token_revoked",
  "sdk_key.created",
  "sdk_key.revoked",
  "app.registry_credentials_changed",
  "app_server.install_command_created",
  "app.logs_cleared",
  "patch.applied",
  "patch.failed",
  "git.connected",
  "git.disconnected",
  "domain.contact_saved",
  "domain.charged",
  "domain.charge_failed",
  "domain.registered",
  "domain.registration_failed",
  "domain.refunded",
  "domain.refund_failed",
  "domain.renewed",
  "domain.renewal_failed",
  "domain.reminder_sent",
  "domain.nameservers_failed",
  "domain.suspended",
  "domain.auth_code_revealed",
  "domain.spend_cap_changed",
  "domain.settings_changed",
  "domain.registrar_event",
  "domain.transfer_started",
  "domain.transferred",
  "domain.transfer_failed",
  "domain.transfer_stuck",
  "domain.order_abandoned",
  "registrar.balance_low",
] as const;

// Cloud resource kinds are subjects too, so operations on them point at the resource.
export const AUDIT_SUBJECT_TYPES = [
  "workspace",
  "project",
  "backup_box",
  "invoice",
  "agent",
  "database",
  "app",
  "ci_token",
  "sdk_key",
  "git_connection",
  "domain",
  "registrar",
  "bucket",
  "offsite_copy",
  ...CLOUD_RESOURCE_KINDS,
] as const;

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

// The superadmin's log across every workspace. Platform events have no workspace.
export const platformAuditListInput = z.object({
  cursor: z.uuid().nullish(),
  limit: z.number().int().min(1).max(100).default(50),
  workspaceId: z.uuid().optional(),
  actorType: z.enum(AUDIT_ACTOR_TYPES).optional(),
  type: z.enum(AUDIT_EVENT_TYPES).optional(),
});

export type PlatformAuditListInput = z.input<typeof platformAuditListInput>;

// Operations label MCP actors "MCP token <connection ID> (<agent name>)". Events of old OAuth grants
// have no name; the grant ID finds it.
export function mcpAuditLabel(actor: { tokenId: string; label?: string }) {
  return actor.label
    ? `MCP token ${actor.tokenId} (${actor.label})`
    : `MCP token ${actor.tokenId}`;
}

export function parseMcpAuditLabel(label: string | null) {
  const match = /^MCP token (\S+)(?: \((.+)\))?$/s.exec(label ?? "");
  return match?.[1] ? { tokenId: match[1], agentName: match[2] ?? null } : null;
}
