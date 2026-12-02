import { SetupSnippet } from "~/features/mcp/components/SetupSnippet";
import { agentSetupSnippets } from "~/features/mcp/mcp";
import { getBaseUrl } from "~/platform/base-url";
import { Card } from "~/ui/Card";

export function ConnectAgentPanel() {
  const snippets = agentSetupSnippets(getBaseUrl());

  return (
    <Card
      brackets
      title="Connect an agent"
      description="Add Soroi Deploy as a remote MCP server. The agent opens Soroi Deploy in your browser, where you choose its access and a monthly auto-approve cap."
    >
      <SetupSnippet
        title="Claude Code"
        hint="Run in a terminal, then run /mcp in Claude Code to sign in."
        value={snippets.claudeCode}
      />
      <SetupSnippet
        title="Claude Desktop"
        hint="Settings → Connectors → Add custom connector with the server URL. Or add this to claude_desktop_config.json."
        value={snippets.claudeDesktop}
      />
      <SetupSnippet
        title="Cursor"
        hint="Add to ~/.cursor/mcp.json."
        value={snippets.cursor}
      />
      <SetupSnippet title="Server URL" value={snippets.url} />
    </Card>
  );
}
