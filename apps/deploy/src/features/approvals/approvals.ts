import type { Plan, StoredActor } from "~/features/operations/operations";
import { z } from "zod/v4";

export type WaitingPlan = Plan & { actorName: string | null };

// How often the approvals list and the nav count check for new plans.
export const PENDING_REFETCH_MS = 15_000;

export const HISTORY_PAGE_SIZE = 20;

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
  billedSeparately?: boolean;
}) {
  if (cost.billedSeparately)
    return cost.monthlyCents > 0
      ? `${formatMonthlyCents(cost.monthlyCents)} + billed separately`
      : "Billed separately";
  if (!cost.oneOffCents) return formatMonthlyCents(cost.monthlyCents);
  const once = `${formatCents(cost.oneOffCents)} now`;
  return cost.monthlyCents > 0
    ? `${once} + ${formatMonthlyCents(cost.monthlyCents)}`
    : `${once}, once`;
}

// Where a person comes back to from Account's check. The address names the plans they approved, so
// the server renders them as running and the page shows no Approve button in between.
export function approvingHref(href: string, variables: unknown) {
  const { planId, planIds } = variables as {
    planId?: string;
    planIds?: string[];
  };
  const url = new URL(href);
  url.searchParams.set("approving", (planIds ?? [planId]).join(","));
  return url.toString();
}

export const approvalSearch = z.object({
  approving: z.string().optional().catch(undefined),
});

export function approvalPath(planId: string) {
  return `/approvals/${planId}`;
}

// Who asked for a plan, e.g. "Claude Code via MCP". agentNames maps old MCP grant IDs to client names
// for plans without a label.
export function describePlanActor(
  actor: StoredActor,
  agentNames: Record<string, string>,
  personName: string | null = null,
) {
  switch (actor.type) {
    case "mcp":
      return `${actor.label ?? agentNames[actor.tokenId] ?? "An agent"} via MCP`;
    case "assistant":
      return "Assistant";
    case "user":
      return personName ?? "A person in Soroi Deploy";
    case "system":
      return "Soroi Deploy";
  }
}

export function isAgentActor(actor: StoredActor) {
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

// What became of a plan's approval, e.g. "Approved" and "by Kaarel, 24 Dec 2026, 18:02 UTC".
export function describeReview(
  review: NonNullable<Plan["review"]>,
  reviewerName: string | null,
) {
  const by = review.userId
    ? `by ${reviewerName ?? "a former member"}`
    : "automatically";
  return {
    label: review.approved ? "Approved" : "Rejected",
    detail: `${by}, ${formatUtc(review.at)}`,
  };
}

// "23 h 59 min" for an hour or more left, else "12:04" in minutes and seconds.
export function formatCountdown(msLeft: number) {
  const seconds = Math.max(0, Math.floor(msLeft / 1000));
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

// Who asked, as a key: one MCP connection, one person, or the old assistant for one person.
export function actorKey(actor: StoredActor) {
  switch (actor.type) {
    case "mcp":
      return `mcp:${actor.tokenId}`;
    case "assistant":
    case "user":
      return `${actor.type}:${actor.userId}`;
    case "system":
      return "system";
  }
}

// The waiting list, oldest first, so a new plan never pushes the others down. It keeps the plans
// that this tab approved and still runs. Without them a refresh in the middle of a run takes away
// the row.
export function withRunningPlans<T extends { id: string; createdAt: Date }>(
  pending: readonly T[],
  running: readonly T[],
) {
  const waiting = new Set(pending.map((plan) => plan.id));
  return [...pending, ...running.filter((plan) => !waiting.has(plan.id))].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );
}

// Pending plans of the same operation from the same actor, e.g. an agent's 11 "Run images from
// CI" plans. Groups keep the list's order: a group sits where its first plan is.
export function groupPendingPlans<
  T extends { id: string; operation: string; actor: StoredActor },
>(plans: readonly T[]) {
  const groups = new Map<string, { key: string; plans: T[] }>();
  for (const plan of plans) {
    const key = `${actorKey(plan.actor)}|${plan.operation}`;
    const group = groups.get(key);
    if (group) group.plans.push(plan);
    else groups.set(key, { key, plans: [plan] });
  }
  return [...groups.values()];
}
