import type { PaceState } from "~/features/budget/forecast";

export const paceText: Record<PaceState, string> = {
  "no-budget": "No budget set",
  "on-track": "On track",
  ahead: "Spending ahead of pace",
  over: "Will go over the budget",
};

export const paceTone: Record<PaceState, string> = {
  "no-budget": "text-fg-subtle",
  "on-track": "text-good",
  ahead: "text-warn",
  over: "text-warn",
};
