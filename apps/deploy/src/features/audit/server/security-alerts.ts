import type { AuditEventType } from "~/features/audit/audit";
import type { AuditEvent } from "~/features/audit/server/schema";
import { eq } from "drizzle-orm";
import { Workspace } from "~/features/workspaces/server/schema";

type AuditRow = typeof AuditEvent.$inferInsert;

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
};

// Executed operations that add a way into a server or an app.
const ALERT_OPERATIONS: Record<string, string> = {
  "app.connect_ci": "Deploy token created",
  "ssh_key.create": "SSH key added",
  "firewall.create": "Firewall added",
  "firewall.setRules": "Firewall rules changed",
  "firewall.apply": "Firewall added to a server",
  "firewall.remove": "Firewall removed from a server",
  "firewall.delete": "Firewall deleted",
  "server.create": "Server added",
};

export function alertTitle(row: AuditRow) {
  if (row.type === "server.ssh_login") {
    // Only logins with a reason (sshLoginReason): the log keeps the rest.
    const reason = row.details?.reason;
    return typeof reason === "string" ? `SSH login ${reason}` : null;
  }
  if (row.type !== "operation.executed") return ALERT_EVENTS[row.type] ?? null;
  const operation = row.details?.operation;
  return typeof operation === "string"
    ? (ALERT_OPERATIONS[operation] ?? null)
    : null;
}

const MAX_DETAIL_LINES = 10;

// Rows come from recordEvents, so secret keys are gone from the details already.
export function alertEmail(
  row: AuditRow,
  title: string,
  workspaceName: string | null,
  at: Date,
) {
  const actor = row.actorLabel ?? row.actorId;
  const details = Object.entries(row.details ?? {})
    .filter(([key]) => key !== "planId")
    .flatMap(([key, value]): [string, string][] => {
      const text = Array.isArray(value)
        ? value.filter((item) => typeof item !== "object").join(", ")
        : value !== null && typeof value === "object"
          ? ""
          : String(value);
      const label = key.charAt(0).toUpperCase() + key.slice(1);
      return text === "" ? [] : [[label, text.slice(0, 200)]];
    })
    .slice(0, MAX_DETAIL_LINES);
  const facts: [string, string][] = [
    ["By", `${row.actorType}${actor ? ` ${actor}` : ""}`],
    ...details,
  ];
  if (row.ip) facts.push(["IP", row.ip]);
  if (row.userAgent) facts.push(["Device", row.userAgent]);
  facts.push([
    "Time",
    `${at.toISOString().slice(0, 16).replace("T", " ")} UTC`,
  ]);
  return {
    subject: `${title}: ${row.subjectLabel}`,
    title,
    body: [
      workspaceName
        ? `${row.subjectLabel} (${workspaceName})`
        : row.subjectLabel,
      { facts },
    ],
  };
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
    const [workspace] = row.workspaceId
      ? await db
          .select({ name: Workspace.name })
          .from(Workspace)
          .where(eq(Workspace.id, row.workspaceId))
      : [];
    const email = alertEmail(row, title, workspace?.name ?? null, at);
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
