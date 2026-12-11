import type { ToolContext, ToolOutput } from "~/features/mcp/server/tools";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { relayClaimsFromRequest, relayRefused } from "@soroi/mcp";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { authUser } from "~/features/mcp/server/auth-tables";
import { tools } from "~/features/mcp/server/tools";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const INSTRUCTIONS =
  "Soroi Sign collects signatures on a document: qualified ones with Smart-ID (Estonia, Latvia, Lithuania, Belgium) or simple ones with an e-mail code. list_documents and get_document show who has signed. create_document adds a file, add_signer invites a person by e-mail. Agents cannot sign. Give the person the document link.";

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
    { name: "soroi-sign", title: "Soroi Sign", version: "0.1.0" },
    { instructions: INSTRUCTIONS },
  );
  // With read access the write tools are not registered, so they are not listed and a call fails.
  for (const tool of tools.filter((item) => !item.write || ctx.canWrite)) {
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
            text: "The tool failed. Sign logged the error.",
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
  const claims = relayClaimsFromRequest(request, env.AUTH_SECRET, "sign");
  if (!claims) return relayRefused();
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  const [user] = await db
    .select({ name: authUser.name, email: authUser.email })
    .from(authUser)
    .where(eq(authUser.id, claims.userId));
  if (!user) return relayRefused();
  const server = createServer({
    db,
    owner: {
      userId: claims.userId,
      workspaceId: claims.workspaceId,
      name: user.name ?? "",
      email: user.email,
    },
    canWrite: claims.access === "write",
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
