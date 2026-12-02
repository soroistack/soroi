import type { ToolContext, ToolOutput } from "~/features/mcp/server/tools";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { relayClaimsFromRequest, relayRefused } from "@soroi/mcp";
import { TRPCError } from "@trpc/server";
import { publishChange } from "~/features/live/server/live-bus";
import { tools } from "~/features/mcp/server/tools";
import { ensureWorkspaceSetup } from "~/features/workspaces/server/service";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

const INSTRUCTIONS =
  "Soroi Issues is a simple issue tracker: teams with keys (WEB-12), statuses, priorities, assignees, labels and comments. Call get_overview first to learn the team keys, status names, labels and people. Find issues with list_issues and get_issue. Create them with create_issue, change them with update_issue (moving to a done or canceled status closes them) and talk with add_comment. Give the user the issue link.";

function toCallToolResult(output: ToolOutput) {
  const json =
    output.data === undefined
      ? ""
      : `\n\n${JSON.stringify(output.data, null, 2)}`;
  return {
    content: [{ type: "text" as const, text: `${output.text}${json}` }],
    isError: output.isError,
  };
}

function createServer(ctx: ToolContext) {
  const server = new McpServer(
    { name: "soroi-issues", title: "Soroi Issues", version: "0.1.0" },
    { instructions: INSTRUCTIONS },
  );
  // With read access the write tools are not registered, so they are not listed and a call fails.
  for (const tool of tools.filter(
    (item) => !item.write || ctx.actor.canWrite,
  )) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: { readOnlyHint: !tool.write },
      },
      async (input: unknown) => {
        try {
          const output = await tool.run(ctx, tool.input.parse(input));
          if (tool.write && !output.isError) {
            publishChange(ctx.actor.workspaceId);
          }
          return toCallToolResult(output);
        } catch (error) {
          // The service throws NOT_FOUND and BAD_REQUEST with texts written for people.
          if (
            error instanceof TRPCError &&
            error.code !== "INTERNAL_SERVER_ERROR"
          ) {
            return toCallToolResult({ isError: true, text: error.message });
          }
          // The raw error can hold internal details, so the agent gets a fixed text.
          console.error(`MCP tool ${tool.name} failed`, error);
          return toCallToolResult({
            isError: true,
            text: "The tool failed. Issues logged the error.",
          });
        }
      },
    );
  }
  return server;
}

// A workspace that never opened Issues has no team yet. The browser adds it on the first request; so does the MCP.
async function setUpWorkspace(workspaceId: string) {
  const { rows } = await pool.query<{ name: string }>(
    "select name from auth.workspaces where id = $1",
    [workspaceId],
  );
  if (rows[0]) await ensureWorkspaceSetup(workspaceId, rows[0].name);
}

// Streamable HTTP in stateless mode. Only Soroi Account calls this: each POST carries a relay token
// and gets a JSON response, with no initialize first.
export async function handleMcpRequest(request: Request) {
  const claims = relayClaimsFromRequest(request, env.AUTH_SECRET, "issues");
  if (!claims) return relayRefused();
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  await setUpWorkspace(claims.workspaceId);
  const server = createServer({
    actor: {
      userId: claims.userId,
      workspaceId: claims.workspaceId,
      canWrite: claims.access === "write",
    },
    baseUrl: env.BASE_URL,
  });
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
