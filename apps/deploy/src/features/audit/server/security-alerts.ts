import type { AuditEventType } from "~/features/audit/audit";
import type { AuditRow } from "~/features/audit/server/alert-email";
import {
  alertEmail,
  loadAlertContext,
  NO_CONTEXT,
} from "~/features/audit/server/alert-email";

// Events that email the owner at once: someone got into a server or into Soroi Deploy,
// changed who can get in, or a safety net broke.
const ALERT_EVENTS: Partial<Record<AuditEventType, string>> = {
  "account.new_browser": "New browser logged in to Soroi Deploy",
  "agent.disconnected": "Server went silent",
  "agent.reconnected": "Server is back",
  "server.security_files_changed": "SSH or security files changed",
  "app.deploy_token_created": "Deploy token created",
  "app.ci_token_created": "CI token created",
  "offsite.copies_failed": "Nightly backup failed",
  "database.credentials_revealed": "Database password revealed",
  "workspace.approval_level_changed": "Approval level changed",
  "git.connected": "Git account connected",
};

// Executed operations that add a way into a server or an app, or change what it runs, its
// secrets or where its domain points.
const ALERT_OPERATIONS: Record<string, string> = {
  "app.connect_ci": "Deploy token created",
  "ssh_key.create": "SSH key added",
  "firewall.create": "Firewall added",
  "firewall.setRules": "Firewall rules changed",
  "firewall.apply": "Firewall added to a server",
  "firewall.remove": "Firewall removed from a server",
  "firewall.delete": "Firewall deleted",
  "server.create": "Server added",
  "app.unset_env": "Environment variables removed",
  "app.change_source": "App source changed",
  "dns_record.delete": "DNS record deleted",
  "zone.import": "DNS records replaced",
  "zone.delete": "DNS zone deleted",
  "app.rotate_database_password": "Database password changed",
  "database.rotate_password": "Database password changed",
};

const SENSITIVE_ALERT_OPERATIONS: Record<string, string> = {
  "app.set_env": "Environment variables changed",
  "dns_record.set": "DNS record changed",
  "database.set_public_access": "Database opened to the internet",
};

export function alertTitle(row: AuditRow) {
  if (row.type === "server.ssh_login") {
    // Only logins with a reason (sshLoginReason): the log keeps the rest.
    const reason = row.details?.reason;
    return typeof reason === "string" ? `SSH login ${reason}` : null;
  }
  if (row.type !== "operation.executed") return ALERT_EVENTS[row.type] ?? null;
  const operation = row.details?.operation;
  if (typeof operation !== "string") return null;
  return (
    ALERT_OPERATIONS[operation] ??
    (row.details?.sensitive
      ? (SENSITIVE_ALERT_OPERATIONS[operation] ?? null)
      : null)
  );
}

async function deliver(due: { row: AuditRow; title: string }[], at: Date) {
  const { env } = await import("~/platform/env");
  if (env.OPERATOR_EMAILS.length === 0) {
    console.warn("Security alert not sent: OPERATOR_EMAILS is empty.");
    return;
  }
  const { db } = await import("~/platform/db");
  const { sendEmail } = await import("~/features/email/server/send-email");
  for (const { row, title } of due) {
    // The alert goes out without the extra facts when they fail to load.
    const context = await loadAlertContext(db, row).catch((error: unknown) => {
      console.error("Loading the facts of a security alert failed", error);
      return NO_CONTEXT;
    });
    const email = alertEmail(row, title, context, at, env.BASE_URL);
    for (const to of env.OPERATOR_EMAILS) {
      try {
        await sendEmail({ to, ...email });
      } catch (error) {
        console.error("Sending a security alert failed", error);
      }
    }
  }
}

// Sends in the background after the rows are written: a slow or failing email never holds up
// or breaks the change that caused the event. Rows of a transaction that rolls back still alert.
export function sendSecurityAlerts(rows: AuditRow[]) {
  const due = rows.flatMap((row) => {
    const title = alertTitle(row);
    return title ? [{ row, title }] : [];
  });
  if (due.length === 0) return;
  deliver(due, new Date()).catch((error: unknown) => {
    console.error("Sending a security alert failed", error);
  });
}
