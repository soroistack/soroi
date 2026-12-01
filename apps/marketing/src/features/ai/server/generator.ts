import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import { createClaudeGenerator } from "~/features/ai/server/claude";
import { demoGenerator } from "~/features/ai/server/demo";
import { env } from "~/platform/env";

export interface Brief {
  title: string;
  brand: string;
  brief: string;
  link: string;
}

// The seam between the app and the model. Tests and keyless dev use the demo generator.
export interface Generator {
  id: string;
  start(brief: Brief): Promise<{ designs: DesignSpec[]; copies: CopyInput[] }>;
  iterate(input: {
    brief: Brief;
    base: DesignSpec;
    copy: CopyInput | null;
    instruction: string;
  }): Promise<DesignSpec[]>;
  copies(input: {
    brief: Brief;
    existing: CopyInput[];
    instruction: string;
  }): Promise<CopyInput[]>;
}

let current: Generator | null = null;

export function generator(): Generator {
  current ??= env.ANTHROPIC_API_KEY
    ? createClaudeGenerator({
        apiKey: env.ANTHROPIC_API_KEY,
        model: env.ANTHROPIC_MODEL,
      })
    : demoGenerator;
  return current;
}
