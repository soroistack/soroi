import type { ToolContext, ToolOutput } from "~/features/mcp/server/tools";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateToken } from "~/features/api-tokens/server/service";
import { tools } from "~/features/mcp/server/tools";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const INSTRUCTIONS =
  "Soroi Translate holds the app's UI texts in every language and is their source of truth. Read texts with list_keys and get_key. Write them with upsert_translations, never by editing the JSON files in the repo: the developer runs `translate pull` to get them. Give every write a message that says why and names the task when you know it. Put texts of a feature that is not released yet on a branch (create_branch, then upsert_translations with branch). Merge it with merge_branch only when the person says the feature ships. Leave notes for writers and translators with comment_key. When you change a text in one language, update the other languages in the same call, or they show as may be out of sync.";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id",
};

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
    { name: "copydeck", title: "Soroi Translate", version: "1.0.0" },
    { instructions: INSTRUCTIONS },
  );
  // A read-only token does not see the write tools at all.
  for (const tool of tools.filter(
    (item) => !item.write || ctx.token.canWrite,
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
          // The raw error can hold internal details, so the agent gets a fixed text.
          console.error(`MCP tool ${tool.name} failed`, error);
          return toCallToolResult({
            isError: true,
            text: "The tool failed. Soroi Translate logged the error.",
          });
        }
      },
    );
  }
  return server;
}

// Streamable HTTP in stateless mode: each POST carries its project token and gets a JSON response.
export async function handleMcpRequest(request: Request) {
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  const token = await authenticateToken(db, request.headers);
  if (!token) {
    return Response.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message: "Send a Soroi Translate project token as a Bearer token.",
        },
        id: null,
      },
      { status: 401, headers: CORS_HEADERS },
    );
  }
  if (request.method !== "POST") {
    return new Response(null, {
      status: 405,
      headers: { ...CORS_HEADERS, Allow: "POST, OPTIONS" },
    });
  }
  const server = createServer({ db, token, baseUrl: env.BASE_URL });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    for (const [name, value] of Object.entries(CORS_HEADERS))
      response.headers.set(name, value);
    return response;
  } finally {
    await server.close();
  }
}
