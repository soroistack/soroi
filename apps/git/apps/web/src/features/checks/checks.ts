export const CHECK_STATES = ["pending", "success", "failure", "error"] as const;
export type CheckState = (typeof CHECK_STATES)[number];
export type CombinedState = "" | "pending" | "success" | "failure";

// Field names follow GitHub's commit status API, so CI tools that already speak it need few changes.
export interface CheckStatus {
  context: string;
  state: CheckState;
  description: string;
  target_url: string;
  created_at: number;
  updated_at: number;
}

// Any failure or error wins, then any pending, then success. No results is "".
export function combine(states: readonly string[]): CombinedState {
  if (states.length === 0) return "";
  if (states.some((s) => s === "failure" || s === "error")) return "failure";
  if (states.includes("pending")) return "pending";
  return "success";
}
