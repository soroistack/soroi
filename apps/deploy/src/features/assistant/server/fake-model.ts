import type {
  AssistantModel,
  ContentBlock,
  ModelReply,
  ModelRequest,
} from "~/features/assistant/server/model";

export interface FakeReply {
  text?: string;
  toolUses?: { name: string; input: unknown }[];
  stopReason?: string;
  inputTokens?: number;
  outputTokens?: number;
}

type ScriptStep = FakeReply | ((request: ModelRequest) => FakeReply);

let toolUseCounter = 0;

function toReply(model: string, spec: FakeReply): ModelReply {
  const content: ContentBlock[] = [];
  if (spec.text) content.push({ type: "text", text: spec.text });
  for (const use of spec.toolUses ?? []) {
    toolUseCounter += 1;
    content.push({
      type: "tool_use",
      id: `toolu_fake_${toolUseCounter}`,
      name: use.name,
      input: use.input,
    });
  }
  return {
    content,
    stopReason:
      spec.stopReason ?? (spec.toolUses?.length ? "tool_use" : "end_turn"),
    usage: [
      {
        model,
        inputTokens: spec.inputTokens ?? 1200,
        outputTokens: spec.outputTokens ?? 150,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      },
    ],
  };
}

// Streams the text in small chunks, like the real model.
function streamText(text: string, onText: (text: string) => void) {
  for (const chunk of text.match(/.{1,12}/gs) ?? []) onText(chunk);
}

// Replies with the steps in order. Records each request for assertions.
export function createScriptedModel(steps: ScriptStep[], id = "fake-model") {
  const requests: ModelRequest[] = [];
  const model: AssistantModel & { requests: ModelRequest[] } = {
    id,
    requests,
    reply(request, { onText }) {
      // The loop mutates its message list after the call, so keep a copy.
      requests.push({ ...request, messages: [...request.messages] });
      const step = steps[requests.length - 1];
      if (!step) {
        return Promise.reject(
          new Error("The scripted model ran out of steps."),
        );
      }
      const spec = typeof step === "function" ? step(request) : step;
      if (spec.text) streamText(spec.text, onText);
      return Promise.resolve(toReply(id, spec));
    },
  };
  return model;
}

type ToolResultContent = Extract<ContentBlock, { type: "tool_result" }>;

function lastUserBlocks(request: ModelRequest): ContentBlock[] {
  const last = request.messages.at(-1);
  if (!last || typeof last.content === "string") {
    return last ? [{ type: "text", text: last.content as string }] : [];
  }
  return last.content as ContentBlock[];
}

function toolResultText(block: ToolResultContent) {
  return typeof block.content === "string" ? block.content : "";
}

function unwrap(text: string) {
  return text
    .replace(/^<tool_output[^>]*>\n?/, "")
    .replace(/\n?<\/tool_output>$/, "");
}

function jsonPart(text: string): unknown {
  const start = text.indexOf("\n\n");
  if (start === -1) return null;
  try {
    return JSON.parse(text.slice(start + 2));
  } catch {
    return null;
  }
}

interface ServerOptions {
  sshKeys?: { id: string; name: string }[];
  images?: { images: { name: string }[] }[];
}

// The dev demo for ASSISTANT_FAKE_MODEL=1. It reacts to a few phrases so the panel can be clicked through without an API key.
function demoStep(request: ModelRequest): FakeReply {
  const blocks = lastUserBlocks(request);
  const results = blocks.filter(
    (block): block is ToolResultContent => block.type === "tool_result",
  );
  if (results.length > 0) {
    const result = results[0];
    if (!result) return { text: "Done." };
    const text = unwrap(toolResultText(result));
    const options = jsonPart(text) as ServerOptions | null;
    if (options?.sshKeys) {
      const key = options.sshKeys[0];
      if (!key) {
        return {
          text: "You have no SSH key yet. Add one on the SSH keys page, then ask again.",
        };
      }
      const image =
        options.images?.flatMap((group) => group.images)[0]?.name ??
        "ubuntu-24.04";
      return {
        text: `I'll plan a CX23 in Helsinki with the SSH key \`${key.name}\`.`,
        toolUses: [
          {
            name: "server_create",
            input: {
              name: `demo-${Date.now().toString(36).slice(-4)}`,
              location: "hel1",
              serverType: "cx23",
              image,
              sshKeyIds: [key.id],
            },
          },
        ],
      };
    }
    const summary = text.split("\n")[0] ?? "";
    if (text.includes("waits for the user's approval")) {
      return {
        text: "The plan is ready. Check the effects and the monthly price on the card below, then approve or reject it.",
      };
    }
    return {
      text: `Here is what Soroi Deploy reports: **${summary}**\n\nThis is the demo model, so the answer stays short. Expand the tool chip above to see the data.`,
    };
  }
  const texts = blocks.flatMap((block) =>
    block.type === "text" ? [block.text] : [],
  );
  // The typed prompt is the last text block. Dokkr's plan updates come before it.
  const question = (texts.at(-1) ?? "").toLowerCase();
  const update = texts.find((text) => text.startsWith("<dokkr_plan_updates>"));
  if (update) {
    const lines = update.split("\n").slice(1, -1);
    return {
      text: `Soroi Deploy reports:\n\n${lines.map((line) => `- ${line}`).join("\n")}`,
    };
  }
  if (question.includes("launch") || question.includes("create")) {
    return {
      text: "First I'll check the server options.",
      toolUses: [{ name: "list_server_options", input: {} }],
    };
  }
  if (question.includes("cpu") || question.includes("server")) {
    return {
      text: "Let me look at your servers.",
      toolUses: [{ name: "list_servers", input: {} }],
    };
  }
  if (question.includes("cost") || question.includes("bill")) {
    return {
      text: "Checking this month's cost.",
      toolUses: [{ name: "get_month_cost", input: {} }],
    };
  }
  return {
    text: "I'm the **demo model**. Try one of these:\n\n- What's using the most CPU?\n- Launch a CX23 in Helsinki with my SSH key\n- What will this month cost?",
  };
}

// The demo model never runs outside development, whatever the flag says.
export function demoModelAllowed(config: {
  APP_ENV: string;
  ASSISTANT_FAKE_MODEL: string;
}) {
  return (
    config.APP_ENV === "development" && config.ASSISTANT_FAKE_MODEL === "1"
  );
}

export function createDemoModel(): AssistantModel {
  return {
    id: "claude-sonnet-5-5",
    reply(request, { onText }) {
      const spec = demoStep(request);
      if (spec.text) streamText(spec.text, onText);
      return Promise.resolve(toReply("claude-sonnet-5-5", spec));
    },
  };
}
