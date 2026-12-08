import type { ToolContext, ToolOutput } from "~/features/mcp/server/tools";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { relayClaimsFromRequest, relayRefused } from "@soroi/mcp";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { tools } from "~/features/mcp/server/tools";
import { memberRole } from "~/features/members/server/members";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const INSTRUCTIONS =
  "Soroi Status checks the workspace's URLs (monitors) on an interval and shows them on public status pages. A monitor is down after two failed checks in a row, degraded when it answers slower than its limit, and in maintenance during a scheduled window. Read with list_monitors, read_status, list_incidents and get_incident. When something breaks, open an incident (create_incident) and keep it current with post_incident_update until it is resolved; the text shows on the public page, so write it short, plain and calm. After an incident, draft the postmortem from get_incident and the user's notes, and save it with write_postmortem. Give the user the links from the answers.";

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
    { name: "soroi-status", title: "Soroi Time", version: "0.1.0" },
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
          if (error instanceof z.ZodError) {
            return toCallToolResult({
              isError: true,
              text: error.issues.map((issue) => issue.message).join(" "),
            });
          }
          // The raw error can hold internal details, so the agent gets a fixed text.
          console.error(`MCP tool ${tool.name} failed`, error);
          return toCallToolResult({
            isError: true,
            text: "The tool failed. Status logged the error.",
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
  const claims = relayClaimsFromRequest(request, env.AUTH_SECRET, "status");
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
