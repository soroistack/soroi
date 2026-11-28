import type {
  McpTool,
  McpToolContext,
  McpToolOutput,
} from "~/features/mcp/server/define-mcp-tool";
import type { DbOrTx } from "~/platform/db";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { TRPCError } from "@trpc/server";
import { authenticateMcpRequest } from "~/features/mcp/server/service";
import {
  buildTools,
  registeredTools,
  toolsForScope,
} from "~/features/mcp/server/tool-registry";
import { defaultOperationsDeps } from "~/features/operations/server/service";

const INSTRUCTIONS =
  "Dokkr runs cloud servers and databases for the user's workspace. Every change is planned first. When a tool result says the change needs approval, show the approval link to the user and wait. Call get_plan_status after the user approves. You cannot approve or reject plans.";

export const MCP_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
};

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
            text: "The tool failed. Dokkr logged the error. Try again later.",
          });
        }
      },
    );
  }
  return server;
}

function unauthorized(baseUrl: string, invalid: boolean) {
  const challenge = [
    `Bearer resource_metadata="${baseUrl}/.well-known/oauth-protected-resource"`,
    invalid ? 'error="invalid_token"' : null,
  ]
    .filter(Boolean)
    .join(", ");
  return Response.json(
    {
      jsonrpc: "2.0",
      error: { code: -32001, message: "Connect this agent to Dokkr first." },
      id: null,
    },
    {
      status: 401,
      headers: { ...MCP_CORS_HEADERS, "WWW-Authenticate": challenge },
    },
  );
}

export interface McpRequestDeps {
  db: DbOrTx;
  baseUrl: string;
  operations?: McpToolContext["operations"];
  tools?: McpTool[];
}

// Streamable HTTP in stateless mode: each POST carries its own token and gets a JSON response.
export async function handleMcpRequest(request: Request, deps: McpRequestDeps) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: MCP_CORS_HEADERS });
  }
  const authenticated = await authenticateMcpRequest(deps.db, request.headers);
  if (!authenticated.ok) {
    return unauthorized(deps.baseUrl, authenticated.reason !== "missing_token");
  }
  if (request.method !== "POST") {
    return new Response(null, {
      status: 405,
      headers: { ...MCP_CORS_HEADERS, Allow: "POST, OPTIONS" },
    });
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
    const response = await transport.handleRequest(request);
    for (const [name, value] of Object.entries(MCP_CORS_HEADERS)) {
      response.headers.set(name, value);
    }
    return response;
  } finally {
    await server.close();
  }
}
