import type { ToolContext, ToolOutput } from "~/features/mcp/server/tools";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateToken } from "~/features/api-tokens/server/service";
import { tools } from "~/features/mcp/server/tools";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const INSTRUCTIONS =
  "Kata is the team's design tool: frames, layers, components and tokens, like Figma. Start with list_projects and get_project, then call get_design_rules before you design: every write follows those rules, and the checks stop writes that break them. Reuse color tokens and components. Build repeated parts as components. Use auto layout for stacks. get_code turns any layer into React with Tailwind v4 classes. Every write needs a message that says why. People watch the editor while you work, so changes show up live.";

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
    { name: "kata", title: "Soroi Design", version: "0.1.0" },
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
            text: "The tool failed. Kata logged the error.",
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
            "Send a Kata token (kata_…) as a Bearer token. Make one on the Connect AI page.",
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
