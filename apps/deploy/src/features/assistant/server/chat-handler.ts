import type { ChatStreamEvent } from "~/features/assistant/assistant";
import type { AssistantTool } from "~/features/assistant/server/tools";
import type { TurnDeps } from "~/features/assistant/server/turn";
import { chatInput } from "~/features/assistant/assistant";
import { getAssistantModel } from "~/features/assistant/server/model-config";
import { buildAssistantTools } from "~/features/assistant/server/tools";
import { runTurn } from "~/features/assistant/server/turn";
import { listResources } from "~/features/cloud-resources/server/service";
import { defaultOperationsDeps } from "~/features/operations/server/service";
import { resolveWorkspace } from "~/features/workspaces/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";
import { createTRPCContext } from "~/platform/trpc";
import { WORKSPACE_HEADER } from "~/platform/workspace-request";

const COUNTED_KINDS = {
  servers: "server",
  volumes: "volume",
  networks: "network",
  firewalls: "firewall",
  "floating IPs": "floating_ip",
  "SSH keys": "ssh_key",
} as const;

async function workspaceCounts(workspaceId: string) {
  const entries = await Promise.all(
    Object.entries(COUNTED_KINDS).map(async ([label, kind]) => [
      label,
      (await listResources(db, workspaceId, kind)).length,
    ]),
  );
  return Object.fromEntries(entries) as Record<string, number>;
}

let tools: AssistantTool[] | null = null;

function turnDeps(): TurnDeps {
  tools ??= buildAssistantTools(defaultOperationsDeps.registry);
  return {
    db,
    model: getAssistantModel(),
    tools,
    operations: defaultOperationsDeps,
    baseUrl: env.BASE_URL,
    budgetCents: env.ASSISTANT_MONTHLY_BUDGET_CENTS,
    workspaceCounts,
  };
}

function jsonError(status: number, message: string) {
  return Response.json({ error: message }, { status });
}

// A JSON body forces a CORS preflight, and the Origin check stops other sites from posting with the user's cookie.
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return origin === null || origin === new URL(env.BASE_URL).origin;
}

// POST /api/assistant/chat. Streams one turn as NDJSON: one ChatStreamEvent per line.
export async function handleChatRequest(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return jsonError(415, "Send JSON.");
  }
  if (!sameOrigin(request)) return jsonError(403, "Forbidden.");
  const { session } = await createTRPCContext({ headers: request.headers });
  if (!session?.user) return jsonError(401, "Sign in to continue.");
  const membership = await resolveWorkspace(
    db,
    session.user.id,
    request.headers.get(WORKSPACE_HEADER),
  );
  if (!membership)
    return jsonError(403, "You are not a member of this workspace.");
  const parsed = chatInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return jsonError(400, "Write a message of up to 4000 characters.");

  const encoder = new TextEncoder();
  const user = { id: session.user.id, name: session.user.name };
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      // An object, so lint does not narrow it across the async calls below.
      const output = { open: true };
      const emit = (event: ChatStreamEvent) => {
        if (!output.open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          output.open = false;
        }
      };
      try {
        await runTurn(
          turnDeps(),
          {
            workspace: membership.workspace,
            user,
            conversationId: parsed.data.conversationId,
            message: parsed.data.message,
            signal: request.signal,
          },
          emit,
        );
      } catch (error) {
        if (!request.signal.aborted) {
          // Logs the error type and status only. The message can quote the conversation.
          console.error("Assistant turn failed", {
            name: error instanceof Error ? error.name : typeof error,
            status:
              typeof error === "object" && error !== null && "status" in error
                ? error.status
                : undefined,
          });
          emit({
            type: "error",
            message: "The assistant could not answer. Try again in a moment.",
          });
        }
      }
      emit({ type: "done" });
      if (output.open) controller.close();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
