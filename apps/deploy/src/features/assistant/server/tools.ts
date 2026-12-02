import type { ModelTool } from "~/features/assistant/server/model";
import type {
  McpTool,
  McpToolContext,
  McpToolOutput,
} from "~/features/mcp/server/define-mcp-tool";
import type { McpActor } from "~/features/mcp/server/grant-actor";
import type { Actor, Plan } from "~/features/operations/operations";
import type { OperationDefinition } from "~/features/operations/server/define-operation";
import type { OperationRegistry } from "~/features/operations/server/registry";
import { z } from "zod/v4";
import { formatMonthlyCents } from "~/features/approvals/approvals";
import { assistantOnlyTools } from "~/features/assistant/server/assistant-tools";
import {
  buildTools,
  toolNameOf,
  registeredTools,
} from "~/features/mcp/server/tool-registry";
import { planForAgent } from "~/features/mcp/server/tool-results";
import { runOperation } from "~/features/operations/server/service";

export type AssistantActor = Extract<Actor, { type: "assistant" }>;

export interface AssistantToolContext extends Omit<McpToolContext, "actor"> {
  actor: AssistantActor;
}

export interface AssistantToolOutput extends McpToolOutput {
  // A plan that waits for the user's approval in the chat.
  approvalPlan?: Plan;
  // Every plan the tool created, so later turns can report its outcome.
  planIds?: string[];
}

export interface AssistantTool {
  name: string;
  title: string;
  description: string;
  access: McpTool["access"];
  input: McpTool["input"];
  run(ctx: AssistantToolContext, input: unknown): Promise<AssistantToolOutput>;
}

// MCP tools that make no sense in the chat. The system prompt carries the workspace,
// and the person runs approved plans from the approval card.
const SKIPPED_MCP_TOOLS = new Set(["get_workspace", "execute_approved_plan"]);

// Read tools type their actor as an MCP actor. The assistant passes a read-only one,
// so a read tool can never start an operation by mistake.
function readOnlyActor(actor: AssistantActor): McpActor {
  return {
    type: "mcp",
    userId: actor.userId,
    tokenId: "dokkr-assistant",
    scope: "read",
    spendCapCents: 0,
  };
}

function readTool(tool: McpTool): AssistantTool {
  return {
    ...tool,
    run: (ctx, input) =>
      tool.run({ ...ctx, actor: readOnlyActor(ctx.actor) }, input),
  };
}

const APPROVAL_NOTE =
  "Soroi Deploy plans the change first. Free changes run at once. Paid and destructive changes wait: the user sees an approval card in this chat and approves or rejects it there. You cannot approve.";

function awaitingApproval(plan: Plan, reason: string): AssistantToolOutput {
  return {
    text: [
      "This change waits for the user's approval. Nothing has changed yet.",
      `Reason: ${reason}`,
      `Plan: ${plan.summary}`,
      `Monthly cost: ${formatMonthlyCents(plan.cost.monthlyCents)} (excl. VAT)`,
      "The user sees an approval card with Approve and Reject buttons below your message. Tell them briefly what the plan does and what it costs, then stop. Soroi Deploy tells you the outcome on the next turn.",
    ].join("\n"),
    data: { status: "awaiting_approval", plan: planForAgent(plan) },
    approvalPlan: plan,
    planIds: [plan.id],
  };
}

// Same name and input as the MCP write tool, but runs with the assistant actor and points to the approval card.
function operationTool(
  tool: McpTool,
  operation: OperationDefinition,
): AssistantTool {
  return {
    name: tool.name,
    title: tool.title,
    description: `${operation.description} ${APPROVAL_NOTE}`,
    access: "write",
    input: tool.input,
    run: async (ctx, toolInput) => {
      const outcome = await runOperation(
        ctx.db,
        {
          workspace: ctx.workspace,
          actor: ctx.actor,
          operation: operation.name,
          input: toolInput,
        },
        ctx.operations,
      );
      if (!outcome.ok) {
        return {
          isError: true,
          text: `Soroi Deploy refused the request: ${outcome.message}`,
          data: { status: "refused", reason: outcome.reason },
        };
      }
      const { plan, decision } = outcome;
      const planIds = [plan.id];
      if ("execution" in outcome) {
        const execution = outcome.execution;
        return execution.ok
          ? {
              text: `Done: ${execution.plan.summary}`,
              data: {
                status: "executed",
                plan: planForAgent(execution.plan),
                result: execution.result,
              },
              planIds,
            }
          : {
              isError: true,
              text: `The change failed: ${execution.message}`,
              data: { status: "failed", reason: execution.reason },
              planIds,
            };
      }
      switch (decision.outcome) {
        case "reject":
          return {
            isError: true,
            text: `Soroi Deploy cannot run this change: ${decision.reason}`,
            data: { status: "rejected", reason: decision.reason },
            planIds,
          };
        case "await_approval":
          return awaitingApproval(plan, decision.reason);
        case "confirm":
        case "auto":
          return awaitingApproval(plan, "This change needs approval.");
      }
    },
  };
}

// The MCP tools (operations as write tools, hand-written read tools) plus assistant-only read tools.
export function buildAssistantTools(
  operations: OperationRegistry,
  extra: McpTool[] = assistantOnlyTools,
): AssistantTool[] {
  const byToolName = new Map(
    [...operations.values()].map((operation) => [
      toolNameOf(operation),
      operation,
    ]),
  );
  return buildTools(operations, [...registeredTools, ...extra]).flatMap(
    (tool): AssistantTool[] => {
      if (SKIPPED_MCP_TOOLS.has(tool.name)) return [];
      const operation = byToolName.get(tool.name);
      if (operation) return [operationTool(tool, operation)];
      return tool.access === "read" ? [readTool(tool)] : [];
    },
  );
}

// Claude needs a JSON Schema object. Defaults make fields optional, so convert the input side.
export function toolInputSchema(tool: Pick<AssistantTool, "input">) {
  const schema = z.toJSONSchema(tool.input, { io: "input" });
  const { $schema: _ignored, ...rest } = schema;
  if (rest.type !== "object") {
    throw new Error("Assistant tool input must be an object schema.");
  }
  return { ...rest, type: "object" as const };
}

// Tool definitions in a stable order, so the prompt cache prefix stays the same between requests.
export function toModelTools(tools: AssistantTool[]): ModelTool[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: toolInputSchema(tool),
  }));
}
