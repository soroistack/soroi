import type { Format } from "~/features/i18n/format";
import type { Translate } from "~/features/i18n/translator";
import type { StoredActor } from "~/features/operations/operations";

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

// The same price as formatPlanCost, in the reader's language. MCP results keep the English one.
export function planCostText(
  t: Translate,
  format: Format,
  cost: { monthlyCents: number; oneOffCents?: number },
) {
  const monthly = (cents: number) =>
    cents === 0
      ? t("approvals.cost.free")
      : t("approvals.cost.monthly", { price: format.money(cents) });
  if (!cost.oneOffCents) return monthly(cost.monthlyCents);
  const once = format.money(cost.oneOffCents);
  return cost.monthlyCents > 0
    ? t("approvals.cost.nowPlusMonthly", {
        once,
        monthly: monthly(cost.monthlyCents),
      })
    : t("approvals.cost.onceNow", { once });
}

export function approvalPath(planId: string) {
  return `/approvals/${planId}`;
}

// Who asked for a plan, e.g. "Claude Code via MCP". agentNames maps old MCP grant IDs to client names
// for plans without a label.
export function describePlanActor(
  actor: StoredActor,
  agentNames: Record<string, string>,
) {
  switch (actor.type) {
    case "mcp":
      return `${actor.label ?? agentNames[actor.tokenId] ?? "An agent"} via MCP`;
    case "assistant":
      return "Assistant";
    case "user":
      return "A person in Soroi Deploy";
    case "system":
      return "Soroi Deploy";
  }
}

export function planActorText(
  t: Translate,
  actor: StoredActor,
  agentNames: Record<string, string>,
) {
  switch (actor.type) {
    case "mcp":
      return t("approvals.actor.mcp", {
        agent:
          actor.label ??
          agentNames[actor.tokenId] ??
          t("approvals.actor.anAgent"),
      });
    case "assistant":
      return t("approvals.actor.assistant");
    case "user":
      return t("approvals.actor.user");
    case "system":
      return t("approvals.actor.system");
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

// "12:04" for minutes and seconds left. Zero when the time passed.
export function formatCountdown(msLeft: number) {
  const seconds = Math.max(0, Math.floor(msLeft / 1000));
  const minutes = Math.floor(seconds / 60);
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

// Pending plans of the same operation from the same actor, e.g. an agent's 11 "Run images from
// CI" plans. Groups keep the list's order: a group sits where its newest plan is.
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

// What one confirmation approves: destructive plans are left out and approved one at a time.
export function splitForBatchApprove<T extends { destructive: boolean }>(
  plans: readonly T[],
) {
  return {
    approvable: plans.filter((plan) => !plan.destructive),
    destructive: plans.filter((plan) => plan.destructive),
  };
}
