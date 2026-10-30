import { z } from "zod/v4";

export const MAX_PROMPT_LENGTH = 4000;

export const ASSISTANT_CHAT_PATH = "/api/assistant/chat";

export const SUGGESTED_PROMPTS = [
  "What's using the most CPU?",
  "Launch a CX23 in Helsinki with my SSH key",
  "What will this month cost?",
] as const;

export const chatInput = z.object({
  conversationId: z.uuid().nullish(),
  message: z.string().trim().min(1).max(MAX_PROMPT_LENGTH),
});

export const conversationIdInput = z.object({ conversationId: z.uuid() });

// One NDJSON line of the chat stream.
export type ChatStreamEvent =
  | { type: "conversation"; conversationId: string; title: string }
  | { type: "text"; text: string }
  | {
      type: "tool_call";
      toolUseId: string;
      name: string;
      title: string;
      input: unknown;
    }
  | {
      type: "tool_result";
      toolUseId: string;
      isError: boolean;
      summary: string;
      output: string;
      approvalPlanId: string | null;
    }
  | { type: "notice"; message: string }
  | { type: "usage"; spentCents: number; budgetCents: number }
  | { type: "error"; message: string }
  | { type: "done" };

export interface ToolResultView {
  isError: boolean;
  summary: string;
  output: string;
  // Set when the tool planned a change that waits for the user's approval.
  approvalPlanId: string | null;
}

export interface ToolCallView {
  toolUseId: string;
  name: string;
  title: string;
  input: unknown;
  // null while the tool runs.
  result: ToolResultView | null;
}

// What the panel renders, in order. Server history and the live stream both reduce to these items.
export type ChatItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "text"; id: string; text: string }
  | { kind: "tool"; id: string; call: ToolCallView }
  | { kind: "approval"; id: string; planId: string }
  | { kind: "notice"; id: string; message: string };

// Applies one stream event to the items. Pure, so the hook and the tests share it.
export function applyChatEvent(
  items: ChatItem[],
  event: ChatStreamEvent,
): ChatItem[] {
  switch (event.type) {
    case "text": {
      const last = items.at(-1);
      if (last?.kind === "text") {
        return [
          ...items.slice(0, -1),
          { ...last, text: last.text + event.text },
        ];
      }
      return [
        ...items,
        { kind: "text", id: `text-${items.length}`, text: event.text },
      ];
    }
    case "tool_call":
      return [
        ...items,
        {
          kind: "tool",
          id: event.toolUseId,
          call: {
            toolUseId: event.toolUseId,
            name: event.name,
            title: event.title,
            input: event.input,
            result: null,
          },
        },
      ];
    case "tool_result": {
      const result = {
        isError: event.isError,
        summary: event.summary,
        output: event.output,
        approvalPlanId: event.approvalPlanId,
      };
      const next = items.map((item) =>
        item.kind === "tool" && item.call.toolUseId === event.toolUseId
          ? { ...item, call: { ...item.call, result } }
          : item,
      );
      return event.approvalPlanId
        ? [
            ...next,
            {
              kind: "approval",
              id: `approval-${event.approvalPlanId}`,
              planId: event.approvalPlanId,
            },
          ]
        : next;
    }
    case "notice":
    case "error":
      return [
        ...items,
        {
          kind: "notice",
          id: `notice-${items.length}`,
          message: event.message,
        },
      ];
    case "conversation":
    case "usage":
    case "done":
      return items;
  }
}

export function conversationTitle(prompt: string) {
  const line = prompt.trim().split("\n")[0] ?? "";
  return line.length > 60 ? `${line.slice(0, 59)}…` : line;
}
