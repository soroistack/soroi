import type { AccessLevel, AgentTarget, RelayAccess } from "@soroi/mcp";
import type { WorkspaceAccess } from "~/features/mcp/server/access";
import { suiteApp } from "@soroi/suite/urls";

export type AppTool = {
  name: string;
  description?: string;
  inputSchema: {
    type: "object";
    properties?: Record<string, unknown>;
    required?: string[];
  };
  [key: string]: unknown;
};

const RANK: Record<AccessLevel, number> = { off: 0, read: 1, write: 2 };

export function targetName(app: AgentTarget) {
  return app === "computer" ? "Computer" : suiteApp(app).name;
}

// The workspaces one agent reaches: the one picked at connect, or all of them for agents connected before the pick.
export function connectionAccess(
  access: WorkspaceAccess[],
  workspaceId: string | null,
) {
  if (!workspaceId) return access;
  return access.filter((workspace) => workspace.workspaceId === workspaceId);
}

// The most an agent may do in the app in any workspace. The tool list follows it; each call checks its own workspace.
export function widestAccess(access: WorkspaceAccess[], app: AgentTarget) {
  let best: { level: RelayAccess; workspaceId: string } | null = null;
  for (const workspace of access) {
    const level = workspace.apps[app];
    if (level === "off") continue;
    if (!best || RANK[level] > RANK[best.level]) {
      best = { level, workspaceId: workspace.workspaceId };
    }
  }
  return best;
}

// An app's tool as the Soroi MCP lists it: app prefix and app name in the description.
// Agents that reach every workspace also get a workspace argument.
export function prefixTool(
  app: AgentTarget,
  tool: AppTool,
  withWorkspace: boolean,
): AppTool {
  const prefixed = {
    ...tool,
    name: `${app}_${tool.name}`,
    description: `Soroi ${targetName(app)}: ${tool.description ?? tool.name}`,
  };
  if (!withWorkspace) return prefixed;
  return {
    ...prefixed,
    inputSchema: {
      ...tool.inputSchema,
      type: "object",
      properties: {
        ...tool.inputSchema.properties,
        workspace: {
          type: "string",
          description:
            "Workspace name or id. Leave it out when only one workspace has this app turned on.",
        },
      },
    },
  };
}

export type WorkspacePick =
  | { ok: true; workspaceId: string; level: RelayAccess }
  | { ok: false; message: string };

// Picks the workspace of one tool call from its `workspace` argument.
export function pickWorkspace(
  access: WorkspaceAccess[],
  app: AgentTarget,
  asked: unknown,
): WorkspacePick {
  const appName = `Soroi ${targetName(app)}`;
  const open = access.filter((workspace) => workspace.apps[app] !== "off");
  if (typeof asked === "string" && asked.trim()) {
    const wanted = asked.trim().toLowerCase();
    const found = access.filter(
      (workspace) =>
        workspace.workspaceId === asked.trim() ||
        workspace.workspaceName.toLowerCase() === wanted,
    );
    if (found.length > 1) {
      return {
        ok: false,
        message: `Several workspaces are named "${asked}". Pass the workspace id.`,
      };
    }
    const workspace = found[0];
    if (!workspace)
      return {
        ok: false,
        message: `You have no workspace "${asked}". Call list_workspaces.`,
      };
    const level = workspace.apps[app];
    if (level === "off") {
      return {
        ok: false,
        message: `${appName} is turned off for agents in "${workspace.workspaceName}". The person can turn it on in Soroi Account settings, MCP.`,
      };
    }
    return { ok: true, workspaceId: workspace.workspaceId, level };
  }
  const [only, ...others] = open;
  if (!only)
    return {
      ok: false,
      message: `${appName} is turned off for agents in every workspace.`,
    };
  if (others.length > 0) {
    const names = open
      .map((workspace) => `"${workspace.workspaceName}"`)
      .join(", ");
    return {
      ok: false,
      message: `Pass the workspace argument. ${appName} is on in ${names}.`,
    };
  }
  const level = only.apps[app];
  if (level === "off")
    throw new Error("An open workspace has the app turned off.");
  return { ok: true, workspaceId: only.workspaceId, level };
}
