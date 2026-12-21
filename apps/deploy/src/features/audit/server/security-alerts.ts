import type { AuditEventType } from "~/features/audit/audit";
import type { AuditEvent } from "~/features/audit/server/schema";
import { eq } from "drizzle-orm";
import { Workspace } from "~/features/workspaces/server/schema";

type AuditRow = typeof AuditEvent.$inferInsert;

// Events that send the owner a Telegram message at once: someone got into a server or into
// Soroi Deploy, changed who can get in, or a safety net broke.
const ALERT_EVENTS: Partial<Record<AuditEventType, string>> = {
  "agent.connected": "New server agent connected",
  "agent.disconnected": "Server agent went silent",
  "agent.reconnected": "Server agent is back",
  "agent.unexpected_ip": "Server agent called from an unexpected IP",
  "server.ssh_login": "SSH login",
  "server.security_files_changed": "Security files changed on a server",
  "app.deploy_token_created": "Deploy token created",
  "app.ci_token_created": "CI token created",
  "workspace.approval_level_changed": "Approval level changed",
  "database.credentials_revealed": "Database password revealed",
  "domain.auth_code_revealed": "Domain transfer code revealed",
  "offsite.copies_failed": "Nightly locked copy failed",
};

// Executed operations that change who or what can reach a server or an app.
const ALERT_OPERATIONS = new Set([
  "app.create",
  "app.set_env",
  "app.connect_ci",
  "ssh_key.create",
  "firewall.create",
  "firewall.setRules",
  "firewall.apply",
  "firewall.remove",
  "firewall.delete",
  "server.create",
]);

// Every operation an agent runs over MCP alerts too.
export function alertTitle(row: AuditRow) {
  if (row.type !== "operation.executed") return ALERT_EVENTS[row.type] ?? null;
  const operation = row.details?.operation;
  if (typeof operation !== "string") return null;
  if (row.actorType === "mcp") return `Agent ran ${operation}`;
  return ALERT_OPERATIONS.has(operation) ? `${operation} ran` : null;
}

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const MAX_DETAIL_LINES = 10;

// Rows come from recordEvents, so secret keys are gone from the details already.
export function alertMessage(
  row: AuditRow,
  title: string,
  workspaceName: string | null,
  at: Date,
) {
  const actor = row.actorLabel ?? row.actorId;
  const details = Object.entries(row.details ?? {})
    .filter(([key]) => key !== "planId")
    .flatMap(([key, value]) => {
      const text = Array.isArray(value)
        ? value.filter((item) => typeof item !== "object").join(", ")
        : value !== null && typeof value === "object"
          ? ""
          : String(value);
      return text === "" ? [] : [`${key}: ${text.slice(0, 200)}`];
    })
    .slice(0, MAX_DETAIL_LINES);
  return [
    `🚨 <b>${escape(title)}</b>`,
    escape(
      workspaceName
        ? `${row.subjectLabel} · ${workspaceName}`
        : row.subjectLabel,
    ),
    escape(`By ${row.actorType}${actor ? ` ${actor}` : ""}`),
    ...details.map(escape),
    `${at.toISOString().slice(0, 16).replace("T", " ")} UTC`,
  ].join("\n");
}

let warnedOff = false;

async function deliver(due: { row: AuditRow; title: string }[], at: Date) {
  const { env } = await import("~/platform/env");
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    if (!warnedOff) {
      console.warn(
        "Security alerts are off: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are not set.",
      );
    }
    warnedOff = true;
    return;
  }
  const config = {
    token: env.TELEGRAM_BOT_TOKEN,
    chatId: env.TELEGRAM_CHAT_ID,
  };
  const { db } = await import("~/platform/db");
  const { sendTelegram } =
    await import("~/features/vulnerabilities/server/service");
  for (const { row, title } of due) {
    const [workspace] = row.workspaceId
      ? await db
          .select({ name: Workspace.name })
          .from(Workspace)
          .where(eq(Workspace.id, row.workspaceId))
      : [];
    const result = await sendTelegram(
      fetch,
      config,
      alertMessage(row, title, workspace?.name ?? null, at),
    );
    if (!result.ok) {
      console.warn(
        `Security alert: Telegram refused a message (${result.reason})`,
      );
    }
  }
}

// Sends in the background after the rows are written: a slow or failing Telegram never holds up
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
