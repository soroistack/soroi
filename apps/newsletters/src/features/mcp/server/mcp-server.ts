import type { ToolContext, ToolOutput } from "~/features/mcp/server/tools";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { relayClaimsFromRequest, relayRefused } from "@soroi/mcp";
import { TRPCError } from "@trpc/server";
import { tools } from "~/features/mcp/server/tools";
import { isAdminRole } from "~/features/members/roles";
import { memberRole } from "~/features/members/server/members";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const INSTRUCTIONS =
  "Soroi Newsletters sends the workspace's newsletters. You write and design the mails, a person changes the words and sends them in the app. Read get_guide before you make one. You cannot send.";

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
    { name: "soroi-newsletters", title: "Soroi Newsletters", version: "0.1.0" },
    { instructions: INSTRUCTIONS },
  );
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
          return toCallToolResult(await tool.run(ctx, tool.input.parse(input)));
        } catch (error) {
          if (
            error instanceof TRPCError &&
            error.code !== "INTERNAL_SERVER_ERROR"
          ) {
            return toCallToolResult({ isError: true, text: error.message });
          }
          console.error(`MCP tool ${tool.name} failed`, error);
          return toCallToolResult({
            isError: true,
            text: "The tool failed. Newsletters logged the error.",
          });
        }
      },
    );
  }
  return server;
}
export async function handleMcpRequest(request: Request) {
  const claims = relayClaimsFromRequest(
    request,
    env.AUTH_SECRET,
    "newsletters",
  );
  if (!claims) return relayRefused();
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  const role = await memberRole(db, claims.workspaceId, claims.userId);
  if (!role) return relayRefused();
  const server = createServer({
    db,
    actor: {
      userId: claims.userId,
      workspaceId: claims.workspaceId,
      isAdmin: isAdminRole(role),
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
