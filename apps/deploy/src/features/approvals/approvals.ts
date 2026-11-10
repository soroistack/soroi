import type { Actor } from "~/features/operations/operations";

// How often the approvals list and the nav count check for new plans.
export const PENDING_REFETCH_MS = 15_000;

const euros = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
});

export function formatCents(cents: number) {
  return euros.format(cents / 100);
}

export function formatMonthlyCents(cents: number) {
  return cents === 0 ? "Free" : `${formatCents(cents)}/month`;
}

// A plan's price: monthly, plus any one-off charge such as a domain's first year.
export function formatPlanCost(cost: {
  monthlyCents: number;
  oneOffCents?: number;
}) {
  if (!cost.oneOffCents) return formatMonthlyCents(cost.monthlyCents);
  const once = `${formatCents(cost.oneOffCents)} now`;
  return cost.monthlyCents > 0
    ? `${once} + ${formatMonthlyCents(cost.monthlyCents)}`
    : `${once}, once`;
}

export function approvalPath(planId: string) {
  return `/approvals/${planId}`;
}

// Who asked for a plan, e.g. "Claude Code via MCP". agentNames maps MCP grant IDs to client names.
export function describePlanActor(
  actor: Actor,
  agentNames: Record<string, string>,
) {
  switch (actor.type) {
    case "mcp":
      return `${agentNames[actor.tokenId] ?? "An agent"} via MCP`;
    case "assistant":
      return "Dokkr assistant";
    case "user":
      return "A person in Dokkr";
    case "system":
      return "Dokkr";
  }
}

export function isAgentActor(actor: Actor) {
  return actor.type === "mcp" || actor.type === "assistant";
}

const utc = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export function formatUtc(date: Date) {
  return `${utc.format(date)} UTC`;
}

// "12:04" for minutes and seconds left. Zero when the time passed.
export function formatCountdown(msLeft: number) {
  const seconds = Math.max(0, Math.floor(msLeft / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
