import type {
  McpTool,
  McpToolContext,
  McpToolOutput,
} from "~/features/mcp/server/define-mcp-tool";
import type { McpAuthFailure } from "~/features/mcp/server/service";
import type { DbOrTx } from "~/platform/db";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { relayRefused } from "@soroi/mcp";
import { TRPCError } from "@trpc/server";
import { authenticateMcpRequest } from "~/features/mcp/server/service";
import {
  buildTools,
  registeredTools,
  toolsForScope,
} from "~/features/mcp/server/tool-registry";
import { defaultOperationsDeps } from "~/features/operations/server/service";

const INSTRUCTIONS =
  "Soroi Deploy runs cloud servers and databases for the user's workspace. Every change is planned first. When a tool result says the change needs approval, show the approval link to the user and wait. Call get_plan_status after the user approves. You cannot approve or reject plans.";

function toCallToolResult(output: McpToolOutput) {
  const json =
    output.data === undefined
      ? ""
      : `\n\n${JSON.stringify(output.data, null, 2)}`;
  return {
    content: [{ type: "text" as const, text: `${output.text}${json}` }],
    isError: output.isError,
  };
}

// One server per request: the tool list depends on the connection's scope.
export function createDokkrMcpServer(ctx: McpToolContext, tools: McpTool[]) {
  const server = new McpServer(
    { name: "dokkr", title: "Soroi Deploy", version: "1.0.0" },
    { instructions: INSTRUCTIONS },
  );
  for (const tool of toolsForScope(tools, ctx.actor.scope)) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: { readOnlyHint: tool.access === "read" },
      },
      async (input: unknown) => {
        try {
          return toCallToolResult(await tool.run(ctx, input));
        } catch (error) {
          // TRPCError messages are written for users, e.g. "SSH key not found."
          if (
            error instanceof TRPCError &&
            error.code !== "INTERNAL_SERVER_ERROR"
          ) {
            return toCallToolResult({ isError: true, text: error.message });
          }
          // The SDK would send the raw error message. It can hold internal details, so log it instead.
          console.error(`MCP tool ${tool.name} failed`, error);
          return toCallToolResult({
            isError: true,
            text: "The tool failed. Soroi Deploy logged the error. Try again later.",
          });
        }
      },
    );
  }
  return server;
}

const WORKSPACE_REFUSALS: Record<
  Exclude<McpAuthFailure["reason"], "invalid_token">,
  string
> = {
  no_workspace: "Pick a workspace for Soroi Deploy.",
  not_member: "You are not a member of this workspace.",
  not_enabled: "Soroi Deploy is not enabled for this workspace.",
};

// Account passes a tool error on to the agent word for word, so a refused tools/call answers with one.
async function refuseWorkspace(request: Request, message: string) {
  const body = (await request.json().catch(() => null)) as {
    id?: unknown;
    method?: unknown;
  } | null;
  const id = body?.id ?? null;
  if (body?.method === "tools/call") {
    return Response.json({
      jsonrpc: "2.0",
      id,
      result: { content: [{ type: "text", text: message }], isError: true },
    });
  }
  return Response.json(
    { jsonrpc: "2.0", id, error: { code: -32003, message } },
    { status: 403 },
  );
}

export interface McpRequestDeps {
  db: DbOrTx;
  baseUrl: string;
  // DEPLOY_RELAY_SECRET, which Soroi Account signs Deploy's relay tokens with.
  secret: string;
  operations?: McpToolContext["operations"];
  tools?: McpTool[];
}

// Streamable HTTP in stateless mode: Soroi Account forwards each call as its own POST, without
// an initialize first, and gets a JSON response.
export async function handleMcpRequest(request: Request, deps: McpRequestDeps) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  const authenticated = await authenticateMcpRequest(
    deps.db,
    request,
    deps.secret,
  );
  if (!authenticated.ok) {
    return authenticated.reason === "invalid_token"
      ? relayRefused()
      : refuseWorkspace(request, WORKSPACE_REFUSALS[authenticated.reason]);
  }

  const operations = deps.operations ?? defaultOperationsDeps;
  const server = createDokkrMcpServer(
    {
      db: deps.db,
      workspace: authenticated.workspace,
      actor: authenticated.actor,
      baseUrl: deps.baseUrl,
      operations,
    },
    deps.tools ?? buildTools(operations.registry, registeredTools),
  );
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
