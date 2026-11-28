import { userByToken } from "~/features/access-tokens/server/service";
import { handleApiV1 } from "~/features/api-v1/server/handler";
import { bearerToken } from "~/features/api-v1/server/http";
import { tools } from "~/features/mcp/server/tools";

// MCP over plain HTTP POST: the streamable HTTP transport without server push, like the Go server.

const PROTOCOL = "2025-06-18";
const OLDER_PROTOCOLS = new Set(["2025-03-26"]);

// One tool answer stays small enough for a model's context. Long logs keep their end.
const MAX_TOOL_TEXT = 60_000;

type Id = string | number | null;

const reply = (status: number, body: unknown, headers?: HeadersInit) =>
  Response.json(body, { status, headers });

function toolResult(text: string, isError: boolean) {
  const cut =
    text.length > MAX_TOOL_TEXT
      ? `[output cut, showing the end]\n${text.slice(-MAX_TOOL_TEXT)}`
      : text;
  return { content: [{ type: "text", text: cut }], isError };
}

// Runs the tool's API v1 request as the same token, then pretty-prints a JSON answer.
async function callTool(request: Request, params: unknown) {
  const p = (params ?? {}) as { name?: unknown; arguments?: unknown };
  const tool = tools.find((t) => t.name === p.name);
  if (!tool) return toolResult(`Unknown tool: ${String(p.name)}`, true);
  const args =
    p.arguments && typeof p.arguments === "object"
      ? (p.arguments as Record<string, unknown>)
      : {};
  const call = tool.call(args);
  if ("error" in call) return toolResult(call.error, true);
  const headers = new Headers({
    authorization: request.headers.get("authorization") ?? "",
  });
  if (call.body !== undefined) headers.set("content-type", "application/json");
  const res = await handleApiV1(
    new Request(new URL(call.path, request.url), {
      method: call.method,
      headers,
      body: call.body === undefined ? undefined : JSON.stringify(call.body),
    }),
  );
  let text = await res.text();
  if (res.headers.get("content-type")?.startsWith("application/json")) {
    try {
      text = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      // Not valid JSON after all. The raw text goes back.
    }
  }
  return toolResult(text, res.status >= 400);
}

// MCP takes only access tokens, never the session cookie, so another site cannot post to it as you.
export async function handleMcp(request: Request) {
  if (request.method !== "POST")
    return new Response("Use POST with a JSON-RPC message\n", {
      status: 405,
      headers: { allow: "POST" },
    });
  const token = bearerToken(request.headers);
  const viewer = token?.startsWith("pgt_") ? await userByToken(token) : null;
  if (!viewer)
    return reply(
      401,
      { error: "Send an access token: Authorization: Bearer pgt_..." },
      { "www-authenticate": 'Bearer realm="PlainGit", error="invalid_token"' },
    );

  let message: { id?: Id; method?: unknown; params?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 1 << 20) throw new Error("too large");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      throw new Error("not an object");
    message = parsed;
  } catch {
    return reply(400, {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error" },
    });
  }
  // A notification, like notifications/initialized, gets no answer.
  if (message.id === undefined) return new Response(null, { status: 202 });

  const answer = (result: unknown) =>
    reply(200, { jsonrpc: "2.0", id: message.id, result });
  switch (message.method) {
    case "initialize": {
      const asked = (message.params as { protocolVersion?: unknown } | null)
        ?.protocolVersion;
      return answer({
        protocolVersion:
          typeof asked === "string" && OLDER_PROTOCOLS.has(asked)
            ? asked
            : PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: "plaingit", version: "1" },
        instructions:
          "Tools for PlainGit repositories, merge requests and pipelines. Name a repository as owner/name.",
      });
    }
    case "ping":
      return answer({});
    case "tools/list":
      return answer({
        tools: tools.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
        })),
      });
    case "tools/call":
      return answer(await callTool(request, message.params));
    default:
      return reply(200, {
        jsonrpc: "2.0",
        id: message.id,
        error: {
          code: -32601,
          message: `Method not found: ${String(message.method)}`,
        },
      });
  }
}
