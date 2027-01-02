import { createHash } from "node:crypto";
import type { AuditEvent } from "~/features/audit/server/schema";
import type { DeployEmail } from "~/features/email/server/send-email";
import type { DbOrTx } from "~/platform/db";
import { accountUrl } from "~/features/accounts/accounts";
import { formatMonthlyCents, formatUtc } from "~/features/approvals/approvals";
import { formatDuration } from "~/features/apps/components/app-status";
import { parseMcpAuditLabel } from "~/features/audit/audit";
import {
  APPROVAL_LEVEL_TEXT,
  APPROVAL_LEVELS,
} from "~/features/workspaces/workspaces";

export type AuditRow = typeof AuditEvent.$inferInsert;

interface AlertApp {
  id: string;
  name: string;
  slug: string;
  domains: { domain: string; status: string; statusMessage: string | null }[];
}

// What the audit row itself does not hold.
export interface AlertContext {
  workspaceName: string | null;
  personName: string | null;
  serverIp: string | null;
  // The apps on the server, or the apps a new CI token can deploy.
  apps: AlertApp[];
  // What the approved plan listed.
  effects: string[];
  sshKeyName: string | null;
}

export const NO_CONTEXT: AlertContext = {
  workspaceName: null,
  personName: null,
  serverIp: null,
  apps: [],
  effects: [],
  sshKeyName: null,
};

function detail(row: AuditRow, key: string) {
  const value = row.details?.[key];
  return typeof value === "string" ? value : null;
}

function approvalLevelLabel(row: AuditRow, key: "from" | "to") {
  const level = APPROVAL_LEVELS.find((entry) => entry === detail(row, key));
  return level ? APPROVAL_LEVEL_TEXT[level].label : null;
}

function detailList(row: AuditRow, key: string) {
  const value = row.details?.[key];
  return Array.isArray(value)
    ? value.filter((item) => typeof item === "string")
    : [];
}

// The agent reports a key as "<type> SHA256:<hash>", like sshd logs it.
function sshFingerprint(publicKey: string) {
  const data = publicKey.trim().split(/\s+/)[1] ?? "";
  const hash = createHash("sha256").update(Buffer.from(data, "base64"));
  return `SHA256:${hash.digest("base64").replace(/=+$/, "")}`;
}

export async function loadAlertContext(
  db: DbOrTx,
  row: AuditRow,
): Promise<AlertContext> {
  // Loaded on use: these features record audit events themselves.
  const { getUsers } = await import("~/features/accounts/server/service");
  const person = row.actorId
    ? (await getUsers([row.actorId])).get(row.actorId)
    : undefined;
  const personName = person?.name ?? null;
  const { workspaceId } = row;
  if (!workspaceId) return { ...NO_CONTEXT, personName };

  const { getWorkspace } = await import("~/features/workspaces/server/service");
  const { listApps } = await import("~/features/apps/server/service");
  const { getResource, listResources } =
    await import("~/features/cloud-resources/server/service");
  const { getStoredPlan } =
    await import("~/features/operations/server/service");
  const serverId = row.subjectType === "server" ? row.subjectId : null;
  const slugs = detailList(row, "apps");
  const planId = detail(row, "planId");
  const sshKey = detail(row, "key");
  const [workspace, server, apps, plan, sshKeys] = await Promise.all([
    getWorkspace(db, workspaceId),
    serverId
      ? getResource(db, workspaceId, "server", serverId, {
          includeManaged: true,
        })
      : null,
    serverId
      ? listApps(db, workspaceId, { serverId })
      : slugs.length > 0
        ? listApps(db, workspaceId)
        : [],
    planId ? getStoredPlan(db, { planId, workspaceId }) : null,
    sshKey ? listResources(db, workspaceId, "ssh_key") : [],
  ]);
  return {
    workspaceName: workspace?.name ?? null,
    personName,
    serverIp: server?.data.ipv4 ?? null,
    apps: serverId ? apps : apps.filter((app) => slugs.includes(app.slug)),
    effects: plan?.draft.effects ?? [],
    sshKeyName:
      sshKeys.find((key) =>
        sshKey?.endsWith(sshFingerprint(key.data.publicKey)),
      )?.name ?? null,
  };
}

function actorName(row: AuditRow, personName: string | null) {
  if (row.actorType === "system") return "Soroi Deploy";
  const name = personName ?? row.actorLabel ?? "Someone";
  if (row.actorType !== "mcp") return name;
  const agent = parseMcpAuditLabel(row.actorLabel ?? null)?.agentName;
  return `${personName ?? "Someone"}, through ${agent ?? "an AI agent"}`;
}

// Edge and Opera also name Chrome, and Chrome also names Safari.
function browserName(userAgent: string) {
  const browser = [
    ["Edg", "Edge"],
    ["OPR", "Opera"],
    ["Firefox", "Firefox"],
    ["Chrome", "Chrome"],
    ["Safari", "Safari"],
  ].find(([token]) => userAgent.includes(`${token}/`))?.[1];
  const system = [
    ["iPhone", "iPhone"],
    ["iPad", "iPad"],
    ["Android", "Android"],
    ["Mac OS X", "macOS"],
    ["Windows", "Windows"],
    ["Linux", "Linux"],
  ].find(([token]) => userAgent.includes(token ?? ""))?.[1];
  return browser && system ? `${browser} on ${system}` : userAgent;
}

function isDown(app: AlertApp) {
  return (
    app.domains.length > 0 &&
    app.domains.every((domain) => domain.status === "error")
  );
}

function sitesLine(apps: AlertApp[]) {
  const sites = apps.filter((app) =>
    app.domains.some((domain) => domain.status !== "pending_dns"),
  );
  const down = sites.filter(isDown).length;
  if (sites.length === 0) return [];
  if (down === 0)
    return [
      "Every site on it still answers, so probably only its connection to Soroi Deploy broke.",
    ];
  return [
    down === sites.length
      ? "None of the sites on it answer, so the server is probably down."
      : `${down} of the ${sites.length} sites on it do not answer.`,
  ];
}

function bullets(items: string[]) {
  return items.length > 0
    ? [{ text: items.map((item) => `• ${item}`).join("\n") }]
    : [];
}

const SSH_REASONS: Record<string, string> = {
  "without a key": "without an SSH key",
  "with a new key": "with a key that was not used here before",
  "from a new IP": "with a known key, from a new IP address",
};

export function alertEmail(
  row: AuditRow,
  title: string,
  context: AlertContext,
  at: Date,
  baseUrl: string,
): DeployEmail {
  const page = (path: string) => new URL(path, baseUrl).toString();
  const who = actorName(row, context.personName);
  const facts = (rows: [string, string | null][]) => ({
    facts: [
      ...rows,
      ["Workspace", context.workspaceName],
      ["Time", formatUtc(at)],
    ].filter((fact): fact is [string, string] => Boolean(fact[1])),
  });
  const appList = (heading: string, withStatus = false) =>
    context.apps.length > 0
      ? [
          heading,
          {
            list: context.apps.map((app) => {
              const names =
                app.domains.map(({ domain }) => domain).join(", ") ||
                "No domain";
              const problem = withStatus && isDown(app) && app.domains[0];
              return {
                label: app.name,
                url: page(`/apps/${app.id}`),
                note: problem
                  ? `${names}. ${problem.statusMessage ?? "Does not answer."}`
                  : names,
              };
            }),
          },
        ]
      : [];
  const openServer = {
    button: "Open the server",
    url: page(row.subjectId ? `/servers/${row.subjectId}` : "/servers"),
  };
  const serverHistory = (link: string) => ({
    link,
    url: page(
      `/audit?${new URLSearchParams({ type: row.type, subjectId: row.subjectId ?? "" })}`,
    ),
  });

  const body = (): DeployEmail["body"] => {
    switch (row.type) {
      case "agent.disconnected": {
        const last = detail(row, "lastHeartbeatAt");
        const restarted = detail(row, "deployStartedAt");
        return [
          last
            ? `Soroi Deploy last heard from this server ${formatDuration(at.getTime() - Date.parse(last))} ago, on ${formatUtc(new Date(last))}.`
            : "Soroi Deploy never heard from this server.",
          ...(restarted
            ? [
                `Soroi Deploy itself started again on ${formatUtc(new Date(restarted))}. So probably Soroi Deploy was down, not this server. You get another e-mail when the server reports again.`,
              ]
            : sitesLine(context.apps)),
          ...appList("Apps on this server:", !restarted),
          openServer,
          facts([["IP address", context.serverIp]]),
        ];
      }
      case "agent.reconnected": {
        const since = detail(row, "silentSince");
        return [
          since
            ? `The server reports to Soroi Deploy again. It was silent for ${formatDuration(at.getTime() - Date.parse(since))}, since ${formatUtc(new Date(since))}.`
            : "The server reports to Soroi Deploy again.",
          ...appList("Apps on this server:"),
          openServer,
          facts([["IP address", context.serverIp]]),
        ];
      }
      case "server.ssh_login": {
        const reason = detail(row, "reason") ?? "";
        return [
          `${detail(row, "user")} logged in to this server ${SSH_REASONS[reason] ?? reason}.`,
          facts([
            ["From IP", detail(row, "from")],
            ["SSH key", context.sshKeyName ?? detail(row, "key")],
          ]),
          "Not you? Close port 22 in the server's firewall, then remove the key from the server.",
          openServer,
          serverHistory("See all SSH logins to this server"),
        ];
      }
      case "server.security_files_changed":
        return [
          "Files that decide who can get into this server changed.",
          facts([
            ["Changed", detailList(row, "changed").join(", ")],
            ["Added", detailList(row, "added").join(", ")],
            ["Removed", detailList(row, "removed").join(", ")],
          ]),
          openServer,
          serverHistory("See earlier changes on this server"),
        ];
      case "account.new_browser":
        return [
          `${who} logged in to Soroi Deploy in a browser that was not used here before.`,
          facts([
            ["Browser", row.userAgent ? browserName(row.userAgent) : null],
            ["From IP", row.ip ?? null],
          ]),
          "Not you? Sign out the other sessions and change your password.",
          { button: "Check your sessions", url: accountUrl("/security") },
        ];
      case "app.deploy_token_created":
        return [
          `${who} made a new deploy token for this app.${row.details?.replaced ? " The old token stopped working." : ""}`,
          facts([]),
          {
            button: "Open the app",
            url: page(`/apps/${row.subjectId}?tab=ci`),
          },
        ];
      case "app.ci_token_created":
        return [
          `${who} made a CI token.`,
          ...appList("It can deploy these apps:"),
          facts([]),
          { button: "Open the CI tokens", url: page("/settings") },
        ];
      case "database.credentials_revealed":
        return [
          `${who} opened the password of the database role ${detail(row, "role")}.`,
          facts([]),
          "Not you? Rotate the password now, then sign out the other sessions.",
          {
            button: "Open the database",
            url: page(
              row.subjectType === "app"
                ? `/apps/${row.subjectId}?tab=database`
                : `/databases/${row.subjectId}`,
            ),
          },
        ];
      case "workspace.approval_level_changed":
        return [
          `${who} changed how changes are approved in this workspace.`,
          facts([
            ["Before", approvalLevelLabel(row, "from")],
            ["Now", approvalLevelLabel(row, "to")],
          ]),
          { button: "Open the settings", url: page("/settings") },
        ];
      case "git.connected":
        return [
          `${who} connected a git account. Apps can now deploy code from it.`,
          facts([["Account", row.subjectLabel]]),
          { button: "Open the apps", url: page("/apps") },
        ];
      case "offsite.copies_failed":
        return [
          "These copies are missing from last night:",
          ...bullets(detailList(row, "copies")),
          facts([]),
          { button: "Open the databases", url: page("/databases") },
        ];
      default: {
        const cents = row.details?.monthlyCents;
        return [
          `${detail(row, "summary") ?? title}.`,
          ...bullets(context.effects),
          facts([
            ["By", who],
            [
              "Price",
              typeof cents === "number" && cents > 0
                ? `${formatMonthlyCents(cents)} excl. VAT`
                : null,
            ],
          ]),
          {
            button: "Open the change",
            url: page(`/approvals/${detail(row, "planId")}`),
          },
          ...(row.subjectType === "app" && row.subjectId
            ? [{ link: "Open the app", url: page(`/apps/${row.subjectId}`) }]
            : []),
          ...(row.subjectType === "firewall" && row.subjectId
            ? [
                {
                  link: "Open the firewall",
                  url: page(`/firewalls/${row.subjectId}`),
                },
              ]
            : []),
        ];
      }
    }
  };
  return {
    subject: `${title}: ${row.subjectLabel}`,
    mark: row.subjectLabel,
    body: body(),
  };
}
