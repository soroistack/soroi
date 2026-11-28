import { describe, expect, it } from "vitest";
import { applyChatEvent } from "~/features/assistant/assistant";
import {
  toChatItems,
  toModelMessages,
} from "~/features/assistant/server/history";

const toolUse = {
  type: "tool_use",
  id: "toolu_1",
  name: "list_servers",
  input: {},
};

describe("assistant history", () => {
  it("adds a failed tool result after a tool call without one", () => {
    const messages = toModelMessages([
      {
        id: "1",
        role: "user",
        kind: "prompt",
        content: [{ type: "text", text: "hi" }],
        text: "hi",
        tools: null,
      },
      {
        id: "2",
        role: "assistant",
        kind: "reply",
        content: [toolUse],
        text: null,
        tools: null,
      },
    ]);
    expect(messages).toHaveLength(3);
    expect(messages[2]).toMatchObject({
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "toolu_1", is_error: true },
      ],
    });
  });

  it("rebuilds the same items the stream produced", () => {
    const result = {
      isError: false,
      summary: "Planned.",
      output: "Planned.",
      approvalPlanId: "plan-1",
    };
    const stored = toChatItems(
      [
        {
          id: "p",
          role: "user",
          kind: "prompt",
          content: [],
          text: "Launch",
          tools: null,
        },
        {
          id: "r",
          role: "assistant",
          kind: "reply",
          content: [
            { type: "thinking", thinking: "", signature: "s" },
            { type: "text", text: "On it." },
            toolUse,
          ],
          text: null,
          tools: null,
        },
        {
          id: "t",
          role: "user",
          kind: "tool_results",
          content: [],
          text: null,
          tools: [{ toolUseId: "toolu_1", ...result }],
        },
      ],
      new Map([["list_servers", "List servers"]]),
    );
    let streamed = applyChatEvent([], { type: "text", text: "On " });
    streamed = applyChatEvent(streamed, { type: "text", text: "it." });
    streamed = applyChatEvent(streamed, {
      type: "tool_call",
      toolUseId: "toolu_1",
      name: "list_servers",
      title: "List servers",
      input: {},
    });
    streamed = applyChatEvent(streamed, {
      type: "tool_result",
      toolUseId: "toolu_1",
      ...result,
    });
    const shape = (items: typeof stored) =>
      items.map((item) =>
        item.kind === "tool" ? item.call : { ...item, id: "" },
      );
    expect(shape(stored.slice(1))).toEqual(shape(streamed));
    expect(stored.at(-1)).toMatchObject({ kind: "approval", planId: "plan-1" });
  });
});
