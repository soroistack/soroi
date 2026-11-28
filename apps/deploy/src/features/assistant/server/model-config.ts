import type { AssistantModel } from "~/features/assistant/server/model";
import {
  createDemoModel,
  demoModelAllowed,
} from "~/features/assistant/server/fake-model";
import { createAnthropicModel } from "~/features/assistant/server/model";
import { env } from "~/platform/env";

let cached: AssistantModel | null | undefined;

// null when the assistant is not configured.
export function getAssistantModel(): AssistantModel | null {
  if (cached !== undefined) return cached;
  if (demoModelAllowed(env)) {
    cached = createDemoModel();
  } else if (env.ANTHROPIC_API_KEY) {
    cached = createAnthropicModel({
      apiKey: env.ANTHROPIC_API_KEY,
      model: env.ASSISTANT_MODEL,
    });
  } else {
    cached = null;
  }
  return cached;
}
