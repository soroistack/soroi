// Browser-safe: UI code imports this file as "@soroi/mcp/apps". The package root also has server-only code.
// The apps that serve tools to the Soroi MCP at account.soroi.dev/mcp, in the order of the settings page.
export const MCP_APPS = [
  "deploy",
  "git",
  "issues",
  "notes",
  "docs",
  "files",
  "pdf",
  "slides",
  "calendar",
  "sheets",
  "photos",
  "split",
  "map",
  "time",
  "chat",
  "support",
  "meet",
  "design",
  "translate",
  "analytics",
  "posts",
  "secrets",
  "errors",
] as const;

export type McpAppId = (typeof MCP_APPS)[number];

// What a person sets access for, per agent: every app, and their own computer, which Account
// reaches itself. "computer" is not an app, so no app ever gets a token for it.
export const AGENT_TARGETS = [...MCP_APPS, "computer"] as const;

export type AgentTarget = (typeof AGENT_TARGETS)[number];

export const ACCESS_LEVELS = ["off", "read", "write"] as const;

export type AccessLevel = (typeof ACCESS_LEVELS)[number];

// What an app may do for an agent that has some access. "off" never reaches an app.
export type RelayAccess = Exclude<AccessLevel, "off">;

// Access before the person changes anything. A computer has private files, so each agent needs a yes.
export function defaultAccess(target: AgentTarget): AccessLevel {
  return target === "computer" ? "off" : "write";
}

export function isMcpApp(id: string): id is McpAppId {
  return (MCP_APPS as readonly string[]).includes(id);
}

// The app prefix of a tool name in the Soroi MCP, e.g. "deploy_list_apps" -> deploy + "list_apps".
export function splitToolName(name: string): { app: AgentTarget; tool: string } | null {
  const cut = name.indexOf("_");
  if (cut <= 0) return null;
  const app = name.slice(0, cut);
  const tool = name.slice(cut + 1);
  return (isMcpApp(app) || app === "computer") && tool ? { app, tool } : null;
}
