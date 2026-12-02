import { relayClaimsFromRequest, relayRefused } from "@soroi/mcp";
import { toolList, tools, toolsFor } from "~/features/mcp/server/tools";
import { env } from "~/platform/env";

// MCP over plain HTTP POST: the streamable HTTP transport without server push, as in PlainGit.
// Only Soroi Account calls it, and it sends tools/list and tools/call without initialize.

const PROTOCOL = "2025-06-18";
const OLDER_PROTOCOLS = new Set(["2025-03-26", "2024-11-05"]);

type Id = string | number | null;

const reply = (status: number, body: unknown) =>
  Response.json(body, { status });

function toolResult(value: unknown, isError: boolean) {
  const text =
    typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return { content: [{ type: "text", text }], isError };
}

async function callTool(ownerId: string, canWrite: boolean, params: unknown) {
  const p = (params ?? {}) as { name?: unknown; arguments?: unknown };
  const tool = toolsFor(canWrite).find((t) => t.name === p.name);
  if (!tool) {
    const isWriteTool = tools.some((t) => t.name === p.name);
    return toolResult(
      isWriteTool
        ? `${String(p.name)} changes data, and this agent has read access to Analytics.`
        : `Unknown tool: ${String(p.name)}`,
      true,
    );
  }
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

// MCP takes only Account's relay token, never the session cookie, so another site cannot post to it as you.
export async function handleMcp(request: Request) {
  const claims = relayClaimsFromRequest(request, env.AUTH_SECRET, "analytics");
  if (!claims) return relayRefused();
  if (request.method !== "POST") {
    return new Response("Use POST with a JSON-RPC message\n", {
      status: 405,
      headers: { allow: "POST" },
    });
  }
  // Sites belong to the workspace. Account checked that the person is a member.
  const ownerId = claims.workspaceId;
  const canWrite = claims.access === "write";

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
      return answer({ tools: toolList(canWrite) });
    case "tools/call":
      return answer(await callTool(ownerId, canWrite, message.params));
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
