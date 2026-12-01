import { z } from "zod/v4";

// Limits keep the text inside the smallest banner. The AI gets the same numbers as guidance.
export const COPY_LIMITS = { headline: 60, body: 140, cta: 24 } as const;

export const copyInputSchema = z.object({
  headline: z
    .string()
    .trim()
    .min(1, "Write a headline.")
    .max(COPY_LIMITS.headline),
  body: z.string().trim().max(COPY_LIMITS.body),
  cta: z.string().trim().min(1, "Write a button text.").max(COPY_LIMITS.cta),
});

export type CopyInput = z.infer<typeof copyInputSchema>;

export const looseCopySchema = z.object({
  headline: z
    .string()
    .describe(`At most ${COPY_LIMITS.headline} characters, best under 40.`),
  body: z
    .string()
    .describe(`One sentence, at most ${COPY_LIMITS.body} characters.`),
  cta: z
    .string()
    .describe(
      `Button text, 1 to 3 words, at most ${COPY_LIMITS.cta} characters.`,
    ),
});

function cut(value: string, max: number) {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const words = text.slice(0, max + 1).split(" ");
  words.pop();
  return (words.join(" ") || text.slice(0, max)).replace(/[,;:\-–]+$/, "");
}

// Cuts at a word boundary instead of failing, so one long line does not drop a whole AI round.
export function normalizeCopy(
  input: z.infer<typeof looseCopySchema>,
): CopyInput {
  return {
    headline: cut(input.headline, COPY_LIMITS.headline) || "Your headline",
    body: cut(input.body, COPY_LIMITS.body),
    cta: cut(input.cta, COPY_LIMITS.cta) || "Learn more",
  };
}
