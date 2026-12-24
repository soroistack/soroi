import { z } from "zod/v4";

export const MAX_MEETING_HOURS = 12;

// A planned meeting has a start and an end, both or neither. Shared by the forms, tRPC and MCP.
export const meetingInput = z
  .object({
    title: z.string().trim().max(120, "The title is too long.").default(""),
    startsAt: z.date().nullable().default(null),
    endsAt: z.date().nullable().default(null),
  })
  .refine((value) => (value.startsAt === null) === (value.endsAt === null), {
    message: "A planned meeting needs a start and an end.",
  })
  .refine(
    (value) =>
      !value.startsAt || !value.endsAt || value.endsAt > value.startsAt,
    { message: "The meeting must end after it starts." },
  )
  .refine(
    (value) =>
      !value.startsAt ||
      !value.endsAt ||
      value.endsAt.getTime() - value.startsAt.getTime() <=
        MAX_MEETING_HOURS * 3_600_000,
    { message: `A meeting can last ${MAX_MEETING_HOURS} hours at most.` },
  );

export type MeetingInput = z.input<typeof meetingInput>;

// A line break in a name or a sentence would look like the words of someone else to the AI that reads them.
export const oneLine = (text: string) => text.replace(/[\s\p{Cc}]+/gu, " ");

export const guestName = z
  .string()
  .overwrite(oneLine)
  .trim()
  .min(1, "Type your name.")
  .max(60, "The name is too long.");

export function meetingTitle(meeting: { title: string }) {
  return meeting.title.trim() || "Meeting";
}
