import { z } from "zod/v4";
import { MCP_SCOPES } from "~/features/operations/operations";

export const MCP_PATH = "/mcp";

// Upper limit for the per-agent auto-approve cap. The workspace spend cap still applies on top.
export const MAX_AGENT_SPEND_CAP_CENTS = 1_000_000;

export const SCOPE_LABELS: Record<(typeof MCP_SCOPES)[number], string> = {
  read: "Read only",
  write: "Read & write",
};

export const consentRequestInput = z.object({
  consentCode: z.string().min(1).max(200),
});

export const consentInput = consentRequestInput.extend({
  workspaceId: z.uuid(),
  scope: z.enum(MCP_SCOPES),
  spendCapCents: z.number().int().min(0).max(MAX_AGENT_SPEND_CAP_CENTS),
});

export const revokeGrantInput = z.object({ grantId: z.uuid() });

// Copyable setup for the agents the "Connect an agent" panel lists.
export function agentSetupSnippets(baseUrl: string) {
  const url = `${baseUrl}${MCP_PATH}`;
  return {
    url,
    claudeCode: `claude mcp add --scope user --transport http soroi-deploy ${url}`,
    claudeDesktop: JSON.stringify(
      {
        mcpServers: {
          "soroi-deploy": { command: "npx", args: ["-y", "mcp-remote", url] },
        },
      },
      null,
      2,
    ),
    cursor: JSON.stringify(
      { mcpServers: { "soroi-deploy": { url } } },
      null,
      2,
    ),
  };
}
