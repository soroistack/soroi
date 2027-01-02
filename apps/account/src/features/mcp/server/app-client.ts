import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { appUrl } from "@soroi/suite/urls";
import { env } from "~/platform/env";

const PROTOCOL_VERSION = "2025-06-18";

type JsonRpcAnswer = {
  id?: unknown;
  result?: unknown;
  error?: { message?: string };
};

// The app answers with JSON or with a short event stream. Both hold one JSON-RPC answer.
async function readAnswer(response: Response): Promise<JsonRpcAnswer | null> {
  const text = await response.text();
  if (
    !(response.headers.get("content-type") ?? "").includes("text/event-stream")
  ) {
    return JSON.parse(text) as JsonRpcAnswer;
  }
  for (const line of text.split("\n")) {
    if (!line.startsWith("data:")) continue;
    const message = JSON.parse(line.slice(5)) as JsonRpcAnswer;
    if (message.id === 1) return message;
  }
  return null;
}

function relaySecret(app: RelayClaims["app"]) {
  if (app === "deploy") return env.DEPLOY_RELAY_SECRET;
  if (app === "mail") return env.MAIL_RELAY_SECRET;
  return env.AUTH_SECRET;
}

// Sends one MCP request to an app's /mcp as the person, with a relay token that only this app accepts.
// The apps run stateless MCP servers, so no initialize round trip is needed first.
export async function callApp(
  claims: RelayClaims,
  method: string,
  params: Record<string, unknown>,
  timeoutMs: number,
): Promise<{ ok: true; result: unknown } | { ok: false; message: string }> {
  const secret = relaySecret(claims.app);
  if (!secret) return { ok: false, message: "is not set up" };
  try {
    const response = await fetch(appUrl(claims.app, env.SOROI_DOMAIN, "/mcp"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${signRelayToken(secret, claims)}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": PROTOCOL_VERSION,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      const restarting = [502, 503, 504].includes(response.status);
      console[restarting ? "warn" : "error"](
        `MCP relay to ${claims.app} answered ${response.status}`,
      );
      return { ok: false, message: "did not answer" };
    }
    const answer = await readAnswer(response);
    if (!answer || answer.error) {
      return { ok: false, message: answer?.error?.message ?? "gave no answer" };
    }
    return { ok: true, result: answer.result };
  } catch (error) {
    console.error(`MCP relay to ${claims.app} failed`, error);
    return { ok: false, message: "did not answer" };
  }
}
