import type {
  ChatStreamEvent,
  ToolResultView,
} from "~/features/assistant/assistant";
import type {
  AssistantModel,
  ContentBlock,
  ModelMessage,
} from "~/features/assistant/server/model";
import type { ConversationRow } from "~/features/assistant/server/service";
import type { WorkspaceContext } from "~/features/assistant/server/system-prompt";
import type {
  AssistantActor,
  AssistantTool,
  AssistantToolOutput,
} from "~/features/assistant/server/tools";
import type { PlanStatus } from "~/features/operations/operations";
import type { WorkspaceRow } from "~/features/operations/server/define-operation";
import type { OperationsDeps } from "~/features/operations/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { conversationTitle } from "~/features/assistant/assistant";
import {
  toModelMessages,
  toolResultBlock,
  toolUsesOf,
} from "~/features/assistant/server/history";
import {
  appendMessage,
  countPromptsSince,
  createConversation,
  getConversation,
  loadMessages,
  millicentsToCents,
  monthSpentMillicents,
  recordUsage,
  setReportedPlans,
} from "~/features/assistant/server/service";
import {
  buildSystemPrompt,
  TOOL_OUTPUT_TAG,
} from "~/features/assistant/server/system-prompt";
import { toModelTools } from "~/features/assistant/server/tools";
import { getPlan } from "~/features/operations/server/service";

export const TURN_LIMITS = {
  // Tool rounds per turn. The model may call several tools in one round.
  toolRounds: 8,
  maxOutputTokens: 8000,
  // Prompts per user in the rate-limit window.
  promptsPerWindow: 20,
  windowMs: 10 * 60 * 1000,
  // Messages per conversation. Long threads cost more on every turn.
  conversationMessages: 120,
  // Characters of one tool result the model reads.
  toolOutputChars: 20_000,
  // Characters of one tool result the panel shows.
  toolDisplayChars: 4_000,
};

export interface TurnDeps {
  db: DbOrTx;
  model: AssistantModel | null;
  tools: AssistantTool[];
  operations: OperationsDeps;
  baseUrl: string;
  budgetCents: number;
  // Counts resources for the system prompt.
  workspaceCounts: (workspaceId: string) => Promise<Record<string, number>>;
  now?: () => Date;
  limits?: Partial<typeof TURN_LIMITS>;
}

export interface TurnArgs {
  workspace: WorkspaceRow;
  user: { id: string; name: string };
  conversationId?: string | null;
  message: string;
  signal?: AbortSignal;
}

export type TurnRefusal =
  | "not_configured"
  | "budget_exhausted"
  | "rate_limited"
  | "busy"
  | "not_found"
  | "conversation_full";

export type TurnResult =
  | { ok: true; conversationId: string }
  | { ok: false; reason: TurnRefusal; message: string };

type Emit = (event: ChatStreamEvent) => void;

// One running turn per user and process. A second tab waits for the first reply.
const runningTurns = new Set<string>();

function refuse(reason: TurnRefusal, message: string, emit: Emit): TurnResult {
  emit({ type: "error", message });
  return { ok: false, reason, message };
}

// Stops tool output from closing the wrapper tag early.
function escapeWrapper(text: string) {
  return text.replaceAll(`</${TOOL_OUTPUT_TAG}`, `<\\/${TOOL_OUTPUT_TAG}`);
}

function truncate(text: string, limit: number) {
  return text.length > limit
    ? `${text.slice(0, limit)}\n… (cut off after ${limit} characters)`
    : text;
}

function outputText(output: AssistantToolOutput) {
  const json =
    output.data === undefined ? "" : `\n\n${JSON.stringify(output.data)}`;
  return `${output.text}${json}`;
}

// Tool output goes to the model as untrusted data in a tagged wrapper.
export function wrapToolOutput(toolName: string, text: string, limit: number) {
  return `<${TOOL_OUTPUT_TAG} tool="${toolName}">\n${escapeWrapper(truncate(text, limit))}\n</${TOOL_OUTPUT_TAG}>`;
}

async function runTool(
  tool: AssistantTool | undefined,
  name: string,
  input: unknown,
  ctx: Parameters<AssistantTool["run"]>[0],
): Promise<AssistantToolOutput> {
  if (!tool) return { isError: true, text: `Unknown tool "${name}".` };
  const parsed = tool.input.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
      .join("; ");
    return { isError: true, text: `Invalid input. ${issues}` };
  }
  try {
    return await tool.run(ctx, parsed.data);
  } catch (error) {
    // TRPCError messages are written for people, e.g. "Server not found."
    if (error instanceof TRPCError && error.code !== "INTERNAL_SERVER_ERROR") {
      return { isError: true, text: error.message };
    }
    console.error(`Assistant tool ${name} failed`, error);
    return {
      isError: true,
      text: "The tool failed. Soroi Deploy logged the error. Try again later.",
    };
  }
}

function planUpdateLine(
  plan: NonNullable<Awaited<ReturnType<typeof getPlan>>>,
) {
  const label = `Plan ${plan.id} (${plan.summary})`;
  switch (plan.status) {
    case "approved":
    case "executing":
      return `${label}: the user approved it. It is running.`;
    case "executed":
      return `${label}: the user approved it and it executed. Result: ${truncate(JSON.stringify(plan.result ?? null), 2000)}`;
    case "rejected":
      return `${label}: the user rejected it. Nothing changed.`;
    case "failed":
      return `${label}: it failed. ${plan.error ?? ""}`.trim();
    case "expired":
      return `${label}: it expired before anyone approved it. Nothing changed.`;
    case "pending":
      return null;
  }
}

// Reports plans whose status changed since the model last heard about them.
async function collectPlanUpdates(
  db: DbOrTx,
  conversation: ConversationRow,
  planIds: string[],
) {
  const reported: Record<string, PlanStatus> = {
    ...conversation.reportedPlans,
  };
  const lines: string[] = [];
  for (const planId of new Set(planIds)) {
    const plan = await getPlan(db, {
      planId,
      workspaceId: conversation.workspaceId,
    });
    if (!plan || reported[planId] === plan.status) continue;
    const line = planUpdateLine(plan);
    if (line) lines.push(line);
    reported[planId] = plan.status;
  }
  return { lines, reported };
}

async function openConversation(
  deps: TurnDeps,
  args: TurnArgs,
  emit: Emit,
): Promise<ConversationRow | TurnResult> {
  const owner = { workspaceId: args.workspace.id, userId: args.user.id };
  if (args.conversationId) {
    const found = await getConversation(deps.db, {
      ...owner,
      conversationId: args.conversationId,
    });
    return found ?? refuse("not_found", "Conversation not found.", emit);
  }
  return createConversation(deps.db, {
    ...owner,
    title: conversationTitle(args.message),
  });
}

// Runs one user turn: the model answers, calls tools and streams events until it is done.
export async function runTurn(
  deps: TurnDeps,
  args: TurnArgs,
  emit: Emit,
): Promise<TurnResult> {
  const limits = { ...TURN_LIMITS, ...deps.limits };
  const now = deps.now ?? (() => new Date());
  const { db, model } = deps;
  const workspaceId = args.workspace.id;

  if (!model) {
    return refuse(
      "not_configured",
      "The assistant is not configured. An operator sets ANTHROPIC_API_KEY.",
      emit,
    );
  }
  const budgetMillicents = deps.budgetCents * 1000;
  const budgetLeft = async () =>
    budgetMillicents - (await monthSpentMillicents(db, workspaceId, now()));
  if ((await budgetLeft()) <= 0) {
    return refuse(
      "budget_exhausted",
      "This workspace used its assistant budget for the month. It resets on the 1st (UTC).",
      emit,
    );
  }
  const since = new Date(now().getTime() - limits.windowMs);
  if (
    (await countPromptsSince(db, args.user.id, since)) >=
    limits.promptsPerWindow
  ) {
    return refuse(
      "rate_limited",
      "You sent many messages in a short time. Wait a few minutes and try again.",
      emit,
    );
  }
  if (runningTurns.has(args.user.id)) {
    return refuse(
      "busy",
      "The assistant is still answering your last message.",
      emit,
    );
  }

  runningTurns.add(args.user.id);
  try {
    const opened = await openConversation(deps, args, emit);
    if ("ok" in opened) return opened;
    const conversation = opened;
    emit({
      type: "conversation",
      conversationId: conversation.id,
      title: conversation.title,
    });

    const rows = await loadMessages(db, conversation.id);
    if (rows.length >= limits.conversationMessages) {
      return refuse(
        "conversation_full",
        "This conversation is long. Start a new one to keep answers fast and cheap.",
        emit,
      );
    }

    const updates = await collectPlanUpdates(
      db,
      conversation,
      rows.flatMap((row) => row.planIds),
    );
    const prompt: ContentBlock[] = [
      ...(updates.lines.length > 0
        ? [
            {
              type: "text" as const,
              text: `<dokkr_plan_updates>\n${updates.lines.join("\n")}\n</dokkr_plan_updates>`,
            },
          ]
        : []),
      { type: "text", text: args.message },
    ];
    await appendMessage(db, {
      conversationId: conversation.id,
      role: "user",
      kind: "prompt",
      content: prompt,
      text: args.message,
    });
    const reported = updates.reported;
    await setReportedPlans(db, conversation.id, reported);

    const messages: ModelMessage[] = [
      ...toModelMessages(rows),
      { role: "user", content: prompt },
    ];
    const context: WorkspaceContext = {
      name: args.workspace.name,
      status: args.workspace.status,
      userName: args.user.name,
      counts: await deps.workspaceCounts(workspaceId),
    };
    const system = buildSystemPrompt(context, now());
    const modelTools = toModelTools(deps.tools);
    const toolsByName = new Map(deps.tools.map((tool) => [tool.name, tool]));
    const actor: AssistantActor = { type: "assistant", userId: args.user.id };
    const toolCtx = {
      db,
      workspace: args.workspace,
      actor,
      baseUrl: deps.baseUrl,
      operations: deps.operations,
    };

    for (let round = 0; ; round += 1) {
      const reply = await model.reply(
        {
          system,
          tools: modelTools,
          messages,
          maxTokens: limits.maxOutputTokens,
        },
        {
          onText: (text) => emit({ type: "text", text }),
          signal: args.signal,
        },
      );
      for (const usage of reply.usage) {
        const { model: usedModel, ...tokens } = usage;
        await recordUsage(db, {
          workspaceId,
          userId: args.user.id,
          conversationId: conversation.id,
          model: usedModel,
          usage: tokens,
        });
      }
      const left = await budgetLeft();
      emit({
        type: "usage",
        spentCents: millicentsToCents(budgetMillicents - left),
        budgetCents: deps.budgetCents,
      });
      await appendMessage(db, {
        conversationId: conversation.id,
        role: "assistant",
        kind: "reply",
        content: reply.content,
      });
      messages.push({ role: "assistant", content: reply.content });

      if (reply.stopReason === "refusal") {
        emit({
          type: "notice",
          message: "The assistant declined this request.",
        });
      }
      const uses = toolUsesOf(reply.content);
      if (uses.length === 0) {
        if (reply.stopReason === "max_tokens") {
          emit({ type: "notice", message: "The reply was cut off." });
        }
        break;
      }

      // Tool calls that must not run still need a result, or the next request fails.
      const stopReason =
        reply.stopReason !== "tool_use"
          ? "Not run: the reply was cut off."
          : round >= limits.toolRounds
            ? "Not run: the tool limit for this turn was reached."
            : left <= 0
              ? "Not run: the assistant budget for this month is used up."
              : null;

      const results: ContentBlock[] = [];
      const views: (ToolResultView & { toolUseId: string })[] = [];
      const planIds: string[] = [];
      for (const use of uses) {
        const tool = toolsByName.get(use.name);
        emit({
          type: "tool_call",
          toolUseId: use.id,
          name: use.name,
          title: tool?.title ?? use.name,
          input: use.input,
        });
        const output: AssistantToolOutput = stopReason
          ? { isError: true, text: stopReason }
          : await runTool(tool, use.name, use.input, toolCtx);
        const text = outputText(output);
        const view = {
          isError: output.isError ?? false,
          summary: output.text.split("\n")[0] ?? "",
          output: truncate(text, limits.toolDisplayChars),
          approvalPlanId: output.approvalPlan?.id ?? null,
        };
        emit({ type: "tool_result", toolUseId: use.id, ...view });
        views.push({ toolUseId: use.id, ...view });
        results.push(
          toolResultBlock(
            use.id,
            wrapToolOutput(use.name, text, limits.toolOutputChars),
            view.isError,
          ),
        );
        for (const planId of output.planIds ?? []) {
          const plan = await getPlan(db, { planId, workspaceId });
          if (plan) reported[planId] = plan.status;
          planIds.push(planId);
        }
      }
      await appendMessage(db, {
        conversationId: conversation.id,
        role: "user",
        kind: "tool_results",
        content: results,
        tools: views,
        planIds,
      });
      if (planIds.length > 0) {
        await setReportedPlans(db, conversation.id, reported);
      }
      messages.push({ role: "user", content: results });

      if (stopReason) {
        emit({
          type: "notice",
          message:
            reply.stopReason !== "tool_use"
              ? "The reply was cut off. Ask again with a narrower question."
              : left <= 0
                ? "The assistant budget for this month is used up."
                : "The assistant stopped after many tool calls. Send a message to continue.",
        });
        break;
      }
    }
    return { ok: true, conversationId: conversation.id };
  } finally {
    runningTurns.delete(args.user.id);
  }
}
