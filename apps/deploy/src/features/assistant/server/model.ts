import type Anthropic from "@anthropic-ai/sdk";
import type { TokenUsage } from "~/features/assistant/server/model-prices";

export type ContentBlock = Anthropic.Beta.BetaContentBlockParam;
export type ModelMessage = Anthropic.Beta.BetaMessageParam;
export type ModelTool = Anthropic.Beta.BetaTool;

export interface ModelRequest {
  system: Anthropic.Beta.BetaTextBlockParam[];
  tools: ModelTool[];
  messages: ModelMessage[];
  maxTokens: number;
}

export interface ModelReply {
  content: ContentBlock[];
  stopReason: string | null;
  // One entry per model that ran. A refusal fallback adds a second model.
  usage: (TokenUsage & { model: string })[];
}

export interface ModelCallOptions {
  onText: (text: string) => void;
  signal?: AbortSignal;
}

// The seam between the assistant loop and Claude. Tests and the dev demo pass a scripted fake.
export interface AssistantModel {
  id: string;
  reply(request: ModelRequest, options: ModelCallOptions): Promise<ModelReply>;
}

type BetaUsage = Anthropic.Beta.BetaUsage;

function usageOf(model: string, usage: BetaUsage): ModelReply["usage"] {
  const iterations = usage.iterations ?? [];
  if (iterations.length > 0) {
    return iterations.map((entry) => ({
      model: ("model" in entry ? entry.model : null) ?? model,
      inputTokens: entry.input_tokens,
      outputTokens: entry.output_tokens,
      cacheReadTokens: entry.cache_read_input_tokens,
      cacheWriteTokens: entry.cache_creation_input_tokens,
    }));
  }
  return [
    {
      model,
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      cacheReadTokens: usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    },
  ];
}

// Streams one Messages API call. The SDK import is dynamic so tests and the not-configured path never load it.
export function createAnthropicModel(config: {
  apiKey: string;
  model: string;
}): AssistantModel {
  let client: Anthropic | null = null;
  async function getClient() {
    if (!client) {
      const { default: AnthropicClient } = await import("@anthropic-ai/sdk");
      client = new AnthropicClient({ apiKey: config.apiKey, maxRetries: 2 });
    }
    return client;
  }

  return {
    id: config.model,
    async reply(request, { onText, signal }) {
      const anthropic = await getClient();
      const stream = anthropic.beta.messages.stream(
        {
          model: config.model,
          max_tokens: request.maxTokens,
          system: request.system,
          tools: request.tools,
          messages: request.messages,
          thinking: { type: "adaptive" },
          output_config: { effort: "medium" },
          // Caches the conversation so far. The system prompt carries its own breakpoint.
          cache_control: { type: "ephemeral" },
          // On a safety refusal the API retries on a fallback model it picks.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { signal },
      );
      stream.on("text", onText);
      const message = await stream.finalMessage();
      return {
        content: message.content,
        stopReason: message.stop_reason,
        usage: usageOf(message.model, message.usage),
      };
    },
  };
}
