import type { ToolContext, ToolOutput } from "~/features/mcp/server/tools";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { relayClaimsFromRequest, relayRefused } from "@soroi/mcp";
import { TRPCError } from "@trpc/server";
import { tools } from "~/features/mcp/server/tools";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const INSTRUCTIONS =
  "Soroi Calendar holds each person's own calendars. They do not belong to a workspace, so the workspace makes no difference here. A calendar belongs to one person, who decides who else sees it or may change its events. Read with list_calendars and list_events (dates, with a timeZone). Write with create_event, update_event and delete_event; times need an offset. Soroi Notes pages with a date come back from list_events as notesPages; change those with the Notes tools. Give the user the link from the answer.";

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
    { name: "soroi-calendar", title: "Soroi Calendar", version: "0.1.0" },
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
          return toCallToolResult(await tool.run(ctx, tool.input.parse(input)));
        } catch (error) {
          // The service throws NOT_FOUND with a text written for people.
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
            text: "The tool failed. Calendar logged the error.",
          });
        }
      },
    );
  }
  return server;
}

// Streamable HTTP in stateless mode. Only Soroi Account calls this: each POST carries a relay token
// and gets a JSON response, with no initialize first.
export async function handleMcpRequest(request: Request) {
  const claims = relayClaimsFromRequest(request, env.AUTH_SECRET, "calendar");
  if (!claims) return relayRefused();
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  const server = createServer({
    db,
    actor: {
      userId: claims.userId,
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
