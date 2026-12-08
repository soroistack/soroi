import type { CheckResult, CheckState } from "~/features/monitors/states";

// Failed checks in a row that make a monitor down. One failure can be a network blip.
export const FAILS_TO_DOWN = 2;

// After a failed check the next one runs sooner, so "down" shows within a minute.
export const RETRY_SECONDS = 30;

export function nextState(
  previous: { state: CheckState; failStreak: number },
  result: CheckResult,
): { state: CheckState; failStreak: number } {
  if (result === "up") return { state: "operational", failStreak: 0 };
  if (result === "slow") return { state: "degraded", failStreak: 0 };
  const failStreak = previous.failStreak + 1;
  return {
    state: failStreak >= FAILS_TO_DOWN ? "down" : previous.state,
    failStreak,
  };
}
