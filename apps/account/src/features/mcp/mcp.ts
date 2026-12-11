export const MCP_PATH = "/mcp";

export const DEFAULT_SERVER_NAME = "soroi";

export const SCOPES = [
  {
    id: "user",
    label: "User",
    description: "You, in every project on this computer.",
  },
  {
    id: "local",
    label: "Local",
    description: "You, only in the project folder where you run the command.",
  },
  {
    id: "project",
    label: "Project",
    description:
      "Everyone who works on the project. Saved in .mcp.json, which you commit. Each person signs in and picks their own workspace.",
  },
] as const;

export type Scope = (typeof SCOPES)[number]["id"];

// Claude Code takes only letters, digits, "-" and "_" in a server name.
export function serverName(name: string) {
  return (
    name
      .trim()
      .replace(/[^A-Za-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || DEFAULT_SERVER_NAME
  );
}

export function connectCommand(args: {
  url: string;
  name: string;
  scope: Scope;
}) {
  return `claude mcp add --transport http --scope ${args.scope} ${serverName(args.name)} ${args.url}`;
}

export const UNNAMED_CLIENT = "Unnamed agent";
