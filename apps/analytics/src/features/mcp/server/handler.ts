import { bearerToken } from "~/features/access-tokens/access-tokens";
import { workspaceIdByToken } from "~/features/access-tokens/server/service";
import { toolList, tools } from "~/features/mcp/server/tools";

// MCP over plain HTTP POST: the streamable HTTP transport without server push, as in PlainGit.

const PROTOCOL = "2025-06-18";
const OLDER_PROTOCOLS = new Set(["2025-03-26", "2024-11-05"]);

type Id = string | number | null;

const reply = (status: number, body: unknown, headers?: HeadersInit) =>
  Response.json(body, { status, headers });

function toolResult(value: unknown, isError: boolean) {
  const text =
    typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return { content: [{ type: "text", text }], isError };
}

async function callTool(ownerId: string, params: unknown) {
  const p = (params ?? {}) as { name?: unknown; arguments?: unknown };
  const tool = tools.find((t) => t.name === p.name);
  if (!tool) return toolResult(`Unknown tool: ${String(p.name)}`, true);
  const args = tool.input.safeParse(p.arguments ?? {});
  if (!args.success) return toolResult(args.error.message, true);
  try {
    // Each tool narrows its own arguments; the union of tools hides that from TypeScript.
    const value = await (
      tool.run as (u: string, a: unknown) => Promise<unknown>
    )(ownerId, args.data);
    if (value && typeof value === "object" && "toolError" in value) {
      return toolResult(value.toolError, true);
    }
    return toolResult(value, false);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Tool failed";
    return toolResult(message, true);
  }
}

// MCP takes only access tokens, never the session cookie, so another site cannot post to it as you.
export async function handleMcp(request: Request) {
  if (request.method !== "POST") {
    return new Response("Use POST with a JSON-RPC message\n", {
      status: 405,
      headers: { allow: "POST" },
    });
  }
  const token = bearerToken(request.headers);
  const ownerId = token ? await workspaceIdByToken(token) : null;
  if (!ownerId) {
    return reply(
      401,
      { error: "Send a Glance token: Authorization: Bearer glc_..." },
      { "www-authenticate": 'Bearer realm="Glance", error="invalid_token"' },
    );
  }

  let message: { id?: Id; method?: unknown; params?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 1 << 20) throw new Error("too large");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("not an object");
    }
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
        serverInfo: { name: "glance", version: "1" },
        instructions:
          "Glance is cookieless website analytics for many apps. To add analytics to the app in the current repo, call link_app with its domain and put the returned snippet in the root HTML <head>. Use get_overview to compare apps.",
      });
    }
    case "ping":
      return answer({});
    case "tools/list":
      return answer({ tools: toolList });
    case "tools/call":
      return answer(await callTool(ownerId, message.params));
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
