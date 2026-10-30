import type { ChatItem } from "~/features/assistant/assistant";
import type {
  ContentBlock,
  ModelMessage,
} from "~/features/assistant/server/model";
import type { MessageRow } from "~/features/assistant/server/service";

type StoredMessage = Pick<
  MessageRow,
  "id" | "role" | "kind" | "content" | "text" | "tools"
>;

type ToolUseBlock = Extract<ContentBlock, { type: "tool_use" }>;

export function toolUsesOf(content: unknown[]): ToolUseBlock[] {
  return (content as ContentBlock[]).filter(
    (block): block is ToolUseBlock => block.type === "tool_use",
  );
}

export function toolResultBlock(
  toolUseId: string,
  text: string,
  isError: boolean,
): ContentBlock {
  return {
    type: "tool_result",
    tool_use_id: toolUseId,
    content: text,
    is_error: isError,
  };
}

// The API needs a tool_result for every tool_use. A crash between the two leaves a gap, so fill it.
export function toModelMessages(rows: StoredMessage[]): ModelMessage[] {
  const messages: ModelMessage[] = [];
  rows.forEach((row, index) => {
    messages.push({ role: row.role, content: row.content as ContentBlock[] });
    if (row.role !== "assistant") return;
    const uses = toolUsesOf(row.content);
    if (uses.length === 0 || rows[index + 1]?.kind === "tool_results") return;
    messages.push({
      role: "user",
      content: uses.map((use) =>
        toolResultBlock(use.id, "The tool did not finish. Nothing ran.", true),
      ),
    });
  });
  return messages;
}

// What the panel shows for stored messages. Thinking blocks and plan updates stay hidden.
export function toChatItems(
  rows: StoredMessage[],
  titles: ReadonlyMap<string, string>,
): ChatItem[] {
  const items: ChatItem[] = [];
  for (const row of rows) {
    if (row.kind === "prompt") {
      items.push({ kind: "user", id: row.id, text: row.text ?? "" });
      continue;
    }
    if (row.kind === "reply") {
      (row.content as ContentBlock[]).forEach((block, index) => {
        if (block.type === "text" && block.text.trim() !== "") {
          items.push({
            kind: "text",
            id: `${row.id}-${index}`,
            text: block.text,
          });
        }
        if (block.type === "tool_use") {
          items.push({
            kind: "tool",
            id: block.id,
            call: {
              toolUseId: block.id,
              name: block.name,
              title: titles.get(block.name) ?? block.name,
              input: block.input,
              result: null,
            },
          });
        }
      });
      continue;
    }
    for (const result of row.tools ?? []) {
      const { toolUseId, ...view } = result;
      const at = items.findIndex(
        (item) => item.kind === "tool" && item.call.toolUseId === toolUseId,
      );
      const item = items[at];
      if (item?.kind === "tool") {
        items[at] = { ...item, call: { ...item.call, result: view } };
      }
    }
    for (const result of row.tools ?? []) {
      if (result.approvalPlanId) {
        items.push({
          kind: "approval",
          id: `approval-${result.approvalPlanId}`,
          planId: result.approvalPlanId,
        });
      }
    }
  }
  return items;
}
