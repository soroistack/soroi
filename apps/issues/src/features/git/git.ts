import type { StateKind } from "~/features/workspaces/workspaces";
import { z } from "zod/v4";

export const mrStates = ["open", "merged", "closed"] as const;
export type MrState = (typeof mrStates)[number];

// Status changes made by a webhook use this actor id. It is no person, so activity shows "Soroi Git".
export const GIT_ACTOR_ID = "00000000-0000-0000-0000-000000000000";

// The merge_request webhook of Soroi Git. Other fields are ignored.
export const mergeRequestPayload = z.object({
  action: z.enum(["opened", "updated", "closed", "reopened", "merged"]),
  merge_request: z.object({
    number: z.number().int(),
    title: z.string(),
    state: z.enum(mrStates),
    source_branch: z.string(),
    url: z.url(),
  }),
  repository: z.object({ full_name: z.string() }),
});

export type MrAction = z.infer<typeof mergeRequestPayload>["action"];

// Finds issue ids like WEB-12 in branch names and titles, in any case ("web-12-fix-login").
// Only keys of the workspace's teams count, so "utf-8" links nothing.
export function issueRefsIn(texts: string[], teamKeys: string[]) {
  const keys = new Set(teamKeys.map((k) => k.toUpperCase()));
  const found = new Set<string>();
  for (const text of texts) {
    for (const m of text.matchAll(
      /(?<![A-Za-z0-9])([A-Za-z][A-Za-z0-9]{0,4})-(\d{1,9})(?!\d)/g,
    )) {
      const key = (m[1] ?? "").toUpperCase();
      if (keys.has(key)) found.add(`${key}-${Number(m[2])}`);
    }
  }
  return [...found];
}

// An opened merge request moves its issue to the last started status (In Review by default).
// A merged one moves it to the first completed status (Done). Closed issues never move back.
// `states` come in board order. Returns null when the issue stays where it is.
export function stateAfter(
  action: MrAction,
  current: { id: string; kind: StateKind },
  states: { id: string; kind: StateKind }[],
) {
  if (current.kind === "completed" || current.kind === "canceled") return null;
  const target =
    action === "opened" || action === "reopened"
      ? states.filter((s) => s.kind === "started").at(-1)
      : action === "merged"
        ? states.find((s) => s.kind === "completed")
        : undefined;
  return target && target.id !== current.id ? target.id : null;
}
