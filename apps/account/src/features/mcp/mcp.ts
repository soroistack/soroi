export const MCP_PATH = "/mcp";

// What the settings page and every app show people to connect their agent.
export function connectCommand(baseUrl: string) {
  return `claude mcp add --transport http --scope user soroi ${baseUrl}${MCP_PATH}`;
}

export const UNNAMED_CLIENT = "Unnamed agent";
