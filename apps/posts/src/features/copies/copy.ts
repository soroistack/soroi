import { z } from "zod/v4";

// Limits keep the text inside the smallest banner. The AI gets the same numbers as guidance.
export const COPY_LIMITS = {
  headline: 60,
  body: 140,
  cta: 48,
  kicker: 60,
  pointTitle: 30,
  pointText: 90,
  points: 3,
} as const;

const pointSchema = z.object({
  title: z.string().trim().min(1).max(COPY_LIMITS.pointTitle),
  text: z.string().trim().max(COPY_LIMITS.pointText),
});

export const copyInputSchema = z.object({
  headline: z
    .string()
    .trim()
    .min(1, "Write a headline.")
    .max(COPY_LIMITS.headline),
  body: z.string().trim().max(COPY_LIMITS.body),
  cta: z.string().trim().min(1, "Write a button text.").max(COPY_LIMITS.cta),
  kicker: z.string().trim().max(COPY_LIMITS.kicker).default(""),
  points: z.array(pointSchema).max(COPY_LIMITS.points).default([]),
});

export type CopyInput = z.infer<typeof copyInputSchema>;
// A copy before defaults: kicker and points may be left out.
export type CopyDraft = z.input<typeof copyInputSchema>;
export type CopyPoint = CopyInput["points"][number];

export const looseCopySchema = z.object({
  headline: z
    .string()
    .describe(
      `At most ${COPY_LIMITS.headline} characters, best under 40. One line break allowed: in the card layout the second line takes the accent color.`,
    ),
  body: z
    .string()
    .describe(`One sentence, at most ${COPY_LIMITS.body} characters.`),
  cta: z
    .string()
    .describe(
      `Button text, 1 to 3 words. In the card layout a short closing sentence. At most ${COPY_LIMITS.cta} characters.`,
    ),
  kicker: z
    .string()
    .optional()
    .describe(
      `Optional small line above the headline, at most ${COPY_LIMITS.kicker} characters.`,
    ),
  points: z
    .array(z.object({ title: z.string(), text: z.string() }))
    .optional()
    .describe(
      `Optional, up to ${COPY_LIMITS.points}: numbered points for the card layout (title of 1 to 3 words, one short sentence).`,
    ),
});

function cut(value: string, max: number) {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const words = text.slice(0, max + 1).split(" ");
  words.pop();
  return (words.join(" ") || text.slice(0, max)).replace(/[,;:\-–]+$/, "");
}

// Keeps one line break: the card layout colors the second line.
function cutHeadline(value: string) {
  const [first = "", ...rest] = value.split("\n");
  const second = rest.join(" ");
  const one = cut(first, COPY_LIMITS.headline);
  const two = cut(second, COPY_LIMITS.headline - one.length - 1);
  return two ? `${one}\n${two}` : one;
}

// Cuts at a word boundary instead of failing, so one long line does not drop a whole AI round.
export function normalizeCopy(
  input: z.infer<typeof looseCopySchema>,
): CopyInput {
  return {
    headline: cutHeadline(input.headline) || "Your headline",
    body: cut(input.body, COPY_LIMITS.body),
    cta: cut(input.cta, COPY_LIMITS.cta) || "Learn more",
    kicker: cut(input.kicker ?? "", COPY_LIMITS.kicker),
    points: (input.points ?? [])
      .slice(0, COPY_LIMITS.points)
      .map((point) => ({
        title: cut(point.title, COPY_LIMITS.pointTitle),
        text: cut(point.text, COPY_LIMITS.pointText),
      }))
      .filter((point) => point.title),
  };
}

// One line for places that show a headline as plain text.
export function headlineText(headline: string) {
  return headline.replace(/\n/g, " ");
}
