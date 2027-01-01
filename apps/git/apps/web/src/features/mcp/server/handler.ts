import type { RelayClaims } from "@soroi/mcp";
import type { Viewer } from "~/features/accounts/accounts";
import { relayClaimsFromRequest, relayRefused } from "@soroi/mcp";
import { credentialUser } from "~/features/accounts/server/service";
import { soroiWorkspaceSlug } from "~/features/accounts/server/soroi";
import { handleApiV1AsViewer } from "~/features/api-v1/server/handler";
import { tools, toolsFor } from "~/features/mcp/server/tools";
import { env, suiteMode } from "~/platform/env";

// MCP over plain HTTP POST: the streamable HTTP transport without server push.
// Only Soroi Account calls it, with a relay token for one person. Self-hosted PlainGit has no MCP.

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

// Runs the tool's API v1 request as the person, then pretty-prints a JSON answer.
async function callTool(
  request: Request,
  viewer: Viewer,
  { access, workspaceId }: RelayClaims,
  params: unknown,
) {
  const p = (params ?? {}) as { name?: unknown; arguments?: unknown };
  const tool = tools.find((t) => t.name === p.name);
  if (!tool) return toolResult(`Unknown tool: ${String(p.name)}`, true);
  if (!toolsFor(access).includes(tool))
    return toolResult(
      `Agents may only read in Soroi Git. ${tool.name} changes data. The person can allow changes in Soroi Account.`,
      true,
    );
  const args =
    p.arguments && typeof p.arguments === "object"
      ? (p.arguments as Record<string, unknown>)
      : {};
  const workspace = await soroiWorkspaceSlug(viewer.id, workspaceId);
  if (!workspace)
    return toolResult("The person is not in this workspace.", true);
  const call = tool.call(args, workspace);
  if ("error" in call) return toolResult(call.error, true);
  const headers = new Headers();
  if (call.body !== undefined) headers.set("content-type", "application/json");
  const res = await handleApiV1AsViewer(
    new Request(new URL(call.path, request.url), {
      method: tool.method,
      headers,
      body: call.body === undefined ? undefined : JSON.stringify(call.body),
    }),
    viewer,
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

function noMcp() {
  return reply(404, {
    jsonrpc: "2.0",
    id: null,
    error: {
      code: -32601,
      message:
        "PlainGit has MCP only as Soroi Git. Agents connect to the Soroi MCP in Soroi Account.",
    },
  });
}

// MCP takes only Soroi Account's relay token. Never a pgt_ token or the session cookie.
export async function handleMcp(request: Request) {
  if (!suiteMode) return noMcp();
  // The relay key needs a 32-character secret. A shorter one cannot match Account's.
  const claims =
    env.SOROI_AUTH_SECRET.length >= 32
      ? relayClaimsFromRequest(request, env.SOROI_AUTH_SECRET, "git")
      : null;
  if (!claims) return relayRefused();
  if (request.method !== "POST")
    return new Response("Use POST with a JSON-RPC message\n", {
      status: 405,
      headers: { allow: "POST" },
    });
  const viewer = await credentialUser(claims.userId);
  if (!viewer) return relayRefused();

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
        serverInfo: { name: "plaingit", title: "Soroi Git", version: "1" },
        instructions:
          "Tools for Soroi Git repositories, merge requests and pipelines. Name a repository as owner/name.",
      });
    }
    case "ping":
      return answer({});
    case "tools/list":
      return answer({
        tools: toolsFor(claims.access).map(
          ({ name, method, description, inputSchema }) => ({
            name,
            description,
            inputSchema,
            annotations: { readOnlyHint: method === "GET" },
          }),
        ),
      });
    case "tools/call":
      return answer(await callTool(request, viewer, claims, message.params));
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
