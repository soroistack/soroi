import type { McpAppId, RelayAccess, RelayClaims } from "@soroi/mcp";
import type { AppTool } from "~/features/mcp/server/routing";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { splitToolName } from "@soroi/mcp";
import { accessOf, reachableApps } from "~/features/mcp/server/access";
import { callApp } from "~/features/mcp/server/app-client";
import { askComputer, isOnline } from "~/features/mcp/server/computer-hub";
import { computerOf } from "~/features/mcp/server/computers";
import {
  findActiveConnection,
  touchConnection,
} from "~/features/mcp/server/connections";
import { MCP_CORS_HEADERS, mcpOAuth } from "~/features/mcp/server/oauth";
import {
  connectionAccess,
  pickWorkspace,
  prefixTool,
  targetName,
  widestAccess,
} from "~/features/mcp/server/routing";
import { env } from "~/platform/env";

const LIST_TIMEOUT_MS = 5_000;
const CALL_TIMEOUT_MS = 60_000;

const ABOUT =
  "Soroi is a suite of apps for personal use and for teams. Each tool name starts with its app, e.g. deploy_list_apps. Soroi apps have no AI of their own: you do the thinking, the apps store the results.";

function instructions(agent: Agent) {
  if (agent.workspaceId) {
    return `${ABOUT} This connection works in one workspace, which the person picked. In Soroi Account settings, MCP, they set the workspace and which apps you may read or change. Changes there apply on your next call.`;
  }
  return `${ABOUT} The person decides in Soroi Account settings which apps and workspaces you may read or change. Call list_workspaces first when the person has several workspaces, and pass \`workspace\` to app tools.`;
}

// workspaceId is null for agents connected before people picked a workspace: they reach every workspace.
type Agent = {
  userId: string;
  connectionId: string;
  clientName: string;
  workspaceId: string | null;
};

async function agentAccess(agent: Agent) {
  return connectionAccess(
    await accessOf(agent.userId, agent.connectionId),
    agent.workspaceId,
  );
}

function text(message: string, isError = false) {
  return { content: [{ type: "text" as const, text: message }], isError };
}

async function listAppTools(agent: Agent) {
  const access = await agentAccess(agent);
  const lists = await Promise.all(
    reachableApps().map(async (app) => {
      const widest = widestAccess(access, app);
      if (!widest) return [];
      const answer = await callApp(
        claimsFor(agent, app, widest.workspaceId, widest.level),
        "tools/list",
        {},
        LIST_TIMEOUT_MS,
      );
      if (!answer.ok) return [];
      const tools = (answer.result as { tools?: AppTool[] }).tools ?? [];
      return tools.map((tool) => prefixTool(app, tool, !agent.workspaceId));
    }),
  );
  return [...lists.flat(), ...(await listComputerTools(agent, access))];
}

// The tools the person allowed on their computer. The list stays while the computer is offline,
// because some agents read it only once.
async function listComputerTools(
  agent: Agent,
  access: Awaited<ReturnType<typeof agentAccess>>,
) {
  const widest = widestAccess(access, "computer");
  const computer = widest ? await computerOf(agent.userId) : null;
  if (!widest || !computer) return [];
  return computer.tools
    .filter((tool) => widest.level === "write" || readsOnly(tool))
    .map((tool) => prefixTool("computer", tool, !agent.workspaceId));
}

function readsOnly(tool: AppTool) {
  return (
    (tool.annotations as { readOnlyHint?: boolean } | undefined)
      ?.readOnlyHint === true
  );
}

// The computer checks every call again, against what the person allowed on it.
async function callComputer(
  agent: Agent,
  access: RelayAccess,
  name: string,
  args: Record<string, unknown>,
) {
  const computer = await computerOf(agent.userId);
  if (!computer) {
    return text(
      "No computer is connected. The person can turn it on in Tailor on their computer, on the Claude page.",
      true,
    );
  }
  const tool = computer.tools.find((tool) => tool.name === name);
  if (!tool) {
    return text(
      `${name} is not allowed on ${computer.name}. The person can allow it on that computer, in Tailor, Claude.`,
      true,
    );
  }
  if (access === "read" && !readsOnly(tool)) {
    return text(
      "This agent may only read on the person's computer. They can allow changes in Soroi Account settings, MCP.",
      true,
    );
  }
  const offline = `${computer.name} is offline. It works again when the computer is awake and access is on in Tailor, Claude.`;
  if (!isOnline(computer.keyHash)) return text(offline, true);
  const answer = await askComputer(computer.keyHash, {
    tool: name,
    arguments: args,
    access,
    agent: agent.clientName,
  });
  return answer ?? text(`${computer.name} did not answer in time.`, true);
}

function claimsFor(
  agent: Agent,
  app: McpAppId,
  workspaceId: string,
  access: RelayClaims["access"],
): RelayClaims {
  const { userId, connectionId, clientName } = agent;
  return { app, workspaceId, access, userId, connectionId, clientName };
}

async function listWorkspaces(agent: Agent) {
  const apps = reachableApps();
  const access = await accessOf(agent.userId, agent.connectionId);
  const workspaces = access.map((workspace) => ({
    id: workspace.workspaceId,
    name: workspace.workspaceName,
    apps: Object.fromEntries(apps.map((app) => [app, workspace.apps[app]])),
  }));
  return text(
    `Your workspaces and what you may do in each app (off, read or write).\n\n${JSON.stringify(workspaces, null, 2)}`,
  );
}

async function callTool(
  agent: Agent,
  name: string,
  args: Record<string, unknown>,
) {
  if (name === "list_workspaces" && !agent.workspaceId) {
    return listWorkspaces(agent);
  }
  const target = splitToolName(name);
  if (
    !target ||
    (target.app !== "computer" && !reachableApps().includes(target.app))
  ) {
    return text(`There is no tool ${name}.`, true);
  }
  const { workspace, ...appArgs } = args;
  const access = await agentAccess(agent);
  if (agent.workspaceId && access.length === 0) {
    return text(
      "The person is no longer a member of the workspace of this connection. They must connect you again and pick another workspace.",
      true,
    );
  }
  const pick = pickWorkspace(
    access,
    target.app,
    agent.workspaceId ? undefined : workspace,
  );
  if (!pick.ok) return text(pick.message, true);
  if (target.app === "computer") {
    return callComputer(agent, pick.level, target.tool, appArgs);
  }
  const answer = await callApp(
    claimsFor(agent, target.app, pick.workspaceId, pick.level),
    "tools/call",
    { name: target.tool, arguments: appArgs },
    CALL_TIMEOUT_MS,
  );
  const appName = `Soroi ${targetName(target.app)}`;
  // A read-only workspace has no write tools, so the app does not know the name.
  // SDK apps say so in a tool result, hand-written ones in a JSON-RPC error.
  const unknownTool = answer.ok
    ? isUnknownToolResult(answer.result)
    : /not found/i.test(answer.message);
  if (answer.ok && !unknownTool) {
    return answer.result as ReturnType<typeof text>;
  }
  if (pick.level === "read" && unknownTool) {
    return text(
      `This agent may only read in ${appName} in this workspace. The person can allow changes in Soroi Account settings, MCP.`,
      true,
    );
  }
  if (answer.ok) return answer.result as ReturnType<typeof text>;
  return text(`${appName} ${answer.message}. Try again later.`, true);
}

function isUnknownToolResult(result: unknown) {
  const { isError, content } = (result ?? {}) as {
    isError?: boolean;
    content?: { type?: string; text?: string }[];
  };
  return (
    isError === true &&
    (content ?? []).some(
      (part) =>
        part.type === "text" && /tool \S+ not found/i.test(part.text ?? ""),
    )
  );
}

const LIST_WORKSPACES = {
  name: "list_workspaces",
  title: "List workspaces",
  description:
    "Lists the person's Soroi workspaces and what you may do in each app there (off, read or write).",
  inputSchema: { type: "object" as const, properties: {} },
  annotations: { readOnlyHint: true },
};

function createGatewayServer(agent: Agent) {
  const server = new Server(
    { name: "soroi", title: "Soroi", version: "1.0.0" },
    { capabilities: { tools: {} }, instructions: instructions(agent) },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      ...(agent.workspaceId ? [] : [LIST_WORKSPACES]),
      ...(await listAppTools(agent)),
    ],
  }));
  server.setRequestHandler(CallToolRequestSchema, (request) =>
    callTool(agent, request.params.name, request.params.arguments ?? {}),
  );
  return server;
}

function unauthorized(invalid: boolean) {
  const challenge = [
    `Bearer resource_metadata="${env.BASE_URL}/.well-known/oauth-protected-resource"`,
    invalid ? 'error="invalid_token"' : null,
  ]
    .filter(Boolean)
    .join(", ");
  return Response.json(
    {
      jsonrpc: "2.0",
      error: { code: -32001, message: "Connect this agent to Soroi first." },
      id: null,
    },
    {
      status: 401,
      headers: { ...MCP_CORS_HEADERS, "WWW-Authenticate": challenge },
    },
  );
}

async function agentOf(
  request: Request,
): Promise<Agent | "missing" | "invalid"> {
  const match = /^Bearer\s+(\S+)$/i.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!match?.[1]) return "missing";
  const token = await mcpOAuth().verifyAccessToken(match[1]);
  if (!token) return "invalid";
  const connection = await findActiveConnection(token);
  if (!connection) return "invalid";
  await touchConnection(connection.id);
  return {
    userId: token.userId,
    connectionId: connection.id,
    clientName: connection.clientName,
    workspaceId: connection.workspaceId,
  };
}

// Streamable HTTP in stateless mode: each POST carries its own token and gets a JSON answer.
export async function handleMcpRequest(request: Request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: MCP_CORS_HEADERS });
  }
  const agent = await agentOf(request);
  if (typeof agent === "string") return unauthorized(agent === "invalid");
  if (request.method !== "POST") {
    return new Response(null, {
      status: 405,
      headers: { ...MCP_CORS_HEADERS, Allow: "POST, OPTIONS" },
    });
  }
  const server = createGatewayServer(agent);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    for (const [name, value] of Object.entries(MCP_CORS_HEADERS)) {
      response.headers.set(name, value);
    }
    return response;
  } finally {
    await server.close();
  }
}
