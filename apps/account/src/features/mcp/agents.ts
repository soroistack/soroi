import type { Scope } from "~/features/mcp/mcp";
import { connectCommand, serverName } from "~/features/mcp/mcp";

export const AGENT_GROUPS = [
  {
    label: "Coding agents",
    agents: [
      {
        id: "claude-code",
        name: "Claude Code",
        docs: "https://code.claude.com/docs/en/mcp",
      },
      {
        id: "codex",
        name: "Codex",
        docs: "https://learn.chatgpt.com/docs/extend/mcp?surface=cli",
      },
      {
        id: "grok-build",
        name: "Grok Build (Cursor)",
        docs: "https://docs.grok.com/build/agents-window/mcp",
      },
      {
        id: "vs-code",
        name: "VS Code",
        docs: "https://code.visualstudio.com/docs/agent-customization/mcp-servers",
      },
    ],
  },
  {
    label: "Web chats",
    agents: [
      {
        id: "claude-web",
        name: "Claude",
        docs: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
      },
      {
        id: "chatgpt",
        name: "ChatGPT",
        docs: "https://developers.openai.com/api/docs/guides/developer-mode",
      },
      {
        id: "mistral",
        name: "Mistral Vibe",
        docs: "https://docs.mistral.ai/le-chat/knowledge-integrations/connectors/mcp-connectors",
      },
    ],
  },
] as const;

export type Agent = (typeof AGENT_GROUPS)[number]["agents"][number];
export type AgentId = Agent["id"];

export const AGENTS: Agent[] = AGENT_GROUPS.flatMap((group) => [
  ...group.agents,
]);

export function isCodingAgent(id: AgentId) {
  return AGENT_GROUPS[0].agents.some((agent) => agent.id === id);
}

export type ConnectStep = {
  text: string;
  href?: string;
  code?: { value: string; label: string; file?: string };
};

export function connectSteps(
  id: AgentId,
  args: { url: string; name: string; scope: Scope },
): ConnectStep[] {
  const name = serverName(args.name);
  const url = { value: args.url, label: "server URL" };
  switch (id) {
    case "claude-code":
      return [
        {
          text: "Run this in your terminal.",
          code: { value: connectCommand(args), label: "command" },
        },
        {
          text: "Then run this and sign in with Soroi in the browser window that opens.",
          code: {
            value: `claude mcp login ${name}`,
            label: "login command",
          },
        },
      ];
    case "codex":
      return [
        {
          text: "Run this in your terminal, then sign in with Soroi in the browser window that opens. The Codex IDE extension and the ChatGPT desktop app use the same setup.",
          code: {
            value: `codex mcp add ${name} --url ${args.url}`,
            label: "command",
          },
        },
        {
          text: "If no browser window opens, run this.",
          code: { value: `codex mcp login ${name}`, label: "login command" },
        },
      ];
    case "grok-build":
      return [
        {
          text: `Add this to the file. If it lists other servers already, add only the "${name}" part.`,
          code: {
            value: JSON.stringify(
              { mcpServers: { [name]: { url: args.url } } },
              null,
              2,
            ),
            label: "config",
            file: "~/.cursor/mcp.json",
          },
        },
        {
          text: `Open "Customize" in the sidebar, find ${name} and sign in with Soroi when it asks.`,
        },
      ];
    case "vs-code":
      return [
        {
          text: 'With Copilot selected in the chat, run "Chat: Open Customizations" from the Command Palette and select "MCP Servers".',
        },
        {
          text: 'In the "User" group, select "Add Server" (+), then "HTTP", and enter this URL.',
          code: url,
        },
        {
          text: "Enter this as the server ID.",
          code: { value: name, label: "server ID" },
        },
        {
          text: 'Select "Global", then "Copilot Global", and sign in with Soroi when VS Code asks.',
        },
      ];
    case "claude-web":
      return [
        {
          text: "Open Connectors in Claude",
          href: "https://claude.ai/customize/connectors",
        },
        {
          text: 'Click "+ Add", then "Add custom connector", and enter this URL. On a Team or Enterprise plan an owner adds it in Organization settings, Connectors.',
          code: url,
        },
        {
          text: 'Click "Continue". Under "Sign-in method", choose "OAuth" and "Automatic registration (DCR)".',
        },
        {
          text: 'Click "Add", then connect it and sign in with Soroi. In a chat, turn it on under "+", "Connectors".',
        },
      ];
    case "chatgpt":
      return [
        {
          text: "Open Plugins in ChatGPT",
          href: "https://chatgpt.com/plugins",
        },
        {
          text: 'Select the plus button, then "Add custom MCP server". Name it Soroi and enter this as the "Server URL".',
          code: url,
        },
        {
          text: 'Choose "OAuth". If ChatGPT asks how to register, choose DCR.',
        },
        {
          text: 'Select "I understand and want to continue", then "Create as a plugin".',
        },
        {
          text: "Install the plugin and sign in with Soroi. In a chat, type @ to use it.",
        },
      ];
    case "mistral":
      return [
        {
          text: 'In Mistral Vibe, open the Connectors page, click "+ Add Connector" and switch to the "Custom MCP Connector" tab. Only an administrator can do this.',
        },
        {
          text: 'Name it soroi and enter this as the "Server URL".',
          code: url,
        },
        { text: 'Click "Connect" and sign in with Soroi.' },
      ];
  }
}
