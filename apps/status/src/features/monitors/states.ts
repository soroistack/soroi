// What the checks say about a monitor.
export type CheckState = "unknown" | "operational" | "degraded" | "down";

// What a person sees: the check state, raised by open incidents and replaced by maintenance.
export type ShownState = CheckState | "maintenance";

export type CheckResult = "up" | "slow" | "fail";

export const STATE_LABELS: Record<ShownState, string> = {
  unknown: "No data yet",
  operational: "Operational",
  degraded: "Degraded",
  down: "Down",
  maintenance: "Maintenance",
};

const RANK: Record<ShownState, number> = {
  unknown: 0,
  operational: 1,
  maintenance: 2,
  degraded: 3,
  down: 4,
};

export function worst<T extends ShownState>(states: T[], fallback: T): T {
  return states.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), fallback);
}

// Maintenance hides the check state. An open incident can only make the state worse.
export function shownState(
  checkState: CheckState,
  incidentImpacts: ("degraded" | "down")[],
  inMaintenance: boolean,
): ShownState {
  if (inMaintenance) return "maintenance";
  return worst<ShownState>(incidentImpacts, checkState);
}

// The headline of a status page.
export function summaryOf(states: ShownState[]) {
  const counted = states.filter((state) => state !== "unknown");
  if (counted.includes("down")) {
    return { state: "down" as const, text: "Some systems are down" };
  }
  if (counted.includes("degraded")) {
    return { state: "degraded" as const, text: "Some systems are degraded" };
  }
  if (counted.includes("maintenance")) {
    return { state: "maintenance" as const, text: "Maintenance in progress" };
  }
  return {
    state: "operational" as const,
    text: "All systems operational",
  };
}
