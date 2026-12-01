import type { ToolContext, ToolOutput } from "~/features/mcp/server/tools";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateToken } from "~/features/api-tokens/server/service";
import { tools } from "~/features/mcp/server/tools";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const INSTRUCTIONS =
  "Soroi Marketing makes social posts and ads. A post has a brief, design rounds and copy variants. Call get_design_guide first. Create a post with your own designs and copies, or let Marketing's AI make them. Then iterate with add_designs (based_on the design the team liked). The team picks a design and a copy in the app and exports every size from there. Give the user the post link.";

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
    { name: "soroi-marketing", title: "Soroi Marketing", version: "0.1.0" },
    { instructions: INSTRUCTIONS },
  );
  for (const tool of tools) {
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
            text: "The tool failed. Marketing logged the error.",
          });
        }
      },
    );
  }
  return server;
}

// Streamable HTTP in stateless mode: each POST carries its token and gets a JSON response.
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
          message:
            "Send a Marketing token (smkt_…) as a Bearer token. Make one on the Connect AI page.",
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
