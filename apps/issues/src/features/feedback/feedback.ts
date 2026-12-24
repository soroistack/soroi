import { z } from "zod/v4";

export const feedbackKinds = ["bug", "idea"] as const;
export type FeedbackKind = (typeof feedbackKinds)[number];

export const feedbackKindNames: Record<FeedbackKind, string> = {
  bug: "Bug report",
  idea: "Idea",
};

// The label each kind gets, when the workspace has one with this name.
export const feedbackLabels: Record<FeedbackKind, string> = {
  bug: "Bug",
  idea: "Feature",
};

const MAX_TITLE = 80;

// The first line of the message, cut at a word. The issue keeps the whole message.
export function feedbackTitle(message: string) {
  const line = (message.trim().split("\n")[0] ?? "").replace(/\s+/g, " ");
  if (line.length <= MAX_TITLE) return line.trim();
  // The cut can leave half of an emoji.
  const cut = line.slice(0, MAX_TITLE).replace(/\p{Cs}$/u, "");
  const lastSpace = cut.lastIndexOf(" ");
  return `${lastSpace > MAX_TITLE / 2 ? cut.slice(0, lastSpace) : cut}…`;
}

export const feedbackTeamInput = z.object({
  projectId: z.uuid(),
  // null turns feedback of this project off.
  teamId: z.uuid().nullable(),
});
