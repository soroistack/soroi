import type Anthropic from "@anthropic-ai/sdk";
import type { Brief, Generator } from "~/features/ai/server/generator";
import { z } from "zod/v4";
import { looseCopySchema, normalizeCopy } from "~/features/copies/copy";
import { DESIGN_GUIDE } from "~/features/designs/design-guide";
import { looseSpecSchema, normalizeSpec } from "~/features/designs/spec";

const SYSTEM = `You are the designer and copywriter of a small marketing team. You make social posts and display ads that people stop for. You work from a brief and return design specs and copy as JSON.

${DESIGN_GUIDE}`;

function briefText(brief: Brief) {
  return [
    `Post: ${brief.title}`,
    brief.brand ? `Brand on the post: ${brief.brand}` : null,
    brief.link ? `Link: ${brief.link}` : null,
    `Brief:\n${brief.brief || "(no brief, work from the title)"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

const startSchema = z.object({
  designs: z
    .array(looseSpecSchema)
    .describe("Exactly 4 different design directions."),
  copies: z
    .array(looseCopySchema)
    .describe("Exactly 4 copies, each from another angle."),
});
const designsSchema = z.object({
  designs: z.array(looseSpecSchema).describe("Exactly 3 variants."),
});
const copiesSchema = z.object({
  copies: z.array(looseCopySchema).describe("Exactly 3 new copies."),
});

// One structured Messages API call per AI action. The SDK import is dynamic so keyless dev never loads it.
export function createClaudeGenerator(config: {
  apiKey: string;
  model: string;
}): Generator {
  let client: Anthropic | null = null;

  async function ask<T extends z.ZodType>(
    schema: T,
    prompt: string,
  ): Promise<z.infer<T>> {
    const [{ default: AnthropicClient }, { betaZodOutputFormat }] =
      await Promise.all([
        import("@anthropic-ai/sdk"),
        import("@anthropic-ai/sdk/helpers/beta/zod"),
      ]);
    client ??= new AnthropicClient({ apiKey: config.apiKey, maxRetries: 2 });
    const response = await client.beta.messages.parse({
      model: config.model,
      max_tokens: 16000,
      system: SYSTEM,
      messages: [{ role: "user", content: prompt }],
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
      // On a safety refusal the API retries on a fallback model it picks.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    if (response.stop_reason === "refusal")
      throw new Error("The AI declined this brief.");
    if (!response.parsed_output)
      throw new Error("The AI answer was cut off. Try again.");
    return response.parsed_output as z.infer<T>;
  }

  return {
    id: config.model,
    async start(brief) {
      const result = await ask(
        startSchema,
        `${briefText(brief)}\n\nMake 4 design directions and 4 copies for this post.`,
      );
      return {
        designs: result.designs.slice(0, 4).map(normalizeSpec),
        copies: result.copies.slice(0, 4).map(normalizeCopy),
      };
    },
    async iterate({ brief, base, copy, instruction }) {
      const result = await ask(
        designsSchema,
        `${briefText(brief)}\n\nThe team picked this design:\n${JSON.stringify(base)}\n${
          copy ? `It shows this copy:\n${JSON.stringify(copy)}\n` : ""
        }\nMake 3 variants of it. Keep what works and change this: ${instruction || "try three bolder takes"}`,
      );
      return result.designs.slice(0, 3).map(normalizeSpec);
    },
    async copies({ brief, existing, instruction }) {
      const result = await ask(
        copiesSchema,
        `${briefText(brief)}\n\nCopies the team has now:\n${JSON.stringify(existing)}\n\nWrite 3 new copies that differ from these. ${
          instruction ? `The team asks: ${instruction}` : ""
        }`,
      );
      return result.copies.slice(0, 3).map(normalizeCopy);
    },
  };
}
