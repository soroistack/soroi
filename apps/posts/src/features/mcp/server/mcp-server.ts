import type { ToolContext, ToolOutput } from "~/features/mcp/server/tools";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateToken } from "~/features/api-tokens/server/service";
import { tools } from "~/features/mcp/server/tools";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const INSTRUCTIONS =
  "Soroi Posts makes social posts and ads on an open canvas. It has no AI of its own: you are the designer and copywriter, and the user asks you. Call get_design_guide first. Find posts with list_posts and get_post (it shows the post's design language: follow its voice and rules, and use its colors and fonts as $tokens). A design is any set of elements you place freely; brands may have saved post types (list_post_types) to start from. Start a post with create_post and a first round, add rounds with add_designs (based_on the design the user likes), change one with update_design or update_copy, lay out other sizes in a design's sizes, and keep brands in design languages (list_languages, save_language, set_post_language). The user picks, edits by hand and exports every size in the app. Give the user the post link.";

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
    { name: "soroi-posts", title: "Soroi Posts", version: "0.1.0" },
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
            text: "The tool failed. Posts logged the error.",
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
            "Send a Soroi Posts token (posts_…) as a Bearer token. Make one on the Connect AI page.",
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
