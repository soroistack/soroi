import type { WaitingPlan } from "~/features/approvals/approvals";
import { useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { formatPlanCost } from "~/features/approvals/approvals";
import { ApproveButton } from "~/features/approvals/components/ApproveButton";
import { ExpiredButton } from "~/features/approvals/components/ExpiredButton";
import { ExpiryCountdown } from "~/features/approvals/components/ExpiryCountdown";
import { PlanActorBadge } from "~/features/approvals/components/PlanActorBadge";
import { usePlanExpired } from "~/features/approvals/components/use-plan-expired";
import { Badge } from "~/ui/Badge";
import { Checkbox } from "~/ui/Checkbox";
import { cn } from "~/ui/class-names";
import { Collapse } from "~/ui/Collapse";
import { StatusDot } from "~/ui/StatusDot";

export function ApprovalRow({
  plan,
  agentNames,
  running,
  selected,
  onSelectedChange,
}: {
  plan: WaitingPlan;
  agentNames: Record<string, string>;
  running: boolean;
  selected: boolean;
  // Only for a person who may approve.
  onSelectedChange?: (selected: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const expired = usePlanExpired(plan);
  const effects = plan.effects.filter((effect) => effect !== plan.summary);

  return (
    <div className="hover:bg-raised/50 px-4 transition-colors sm:px-5">
      <div className="flex items-center gap-3">
        {onSelectedChange ? (
          <Checkbox
            aria-label={`Select "${plan.summary}"`}
            checked={selected}
            disabled={running}
            onCheckedChange={(checked) => onSelectedChange(checked)}
          />
        ) : null}
        <div className="group relative flex min-w-0 flex-1 items-center gap-4 py-4">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex items-start gap-2 sm:items-center">
              <StatusDot
                status="pending_approval"
                showLabel={false}
                className="mt-2 sm:mt-0"
              />
              <Link
                to="/approvals/$planId"
                params={{ planId: plan.id }}
                className="text-fg min-w-0 font-medium break-words after:absolute after:inset-0 sm:truncate"
              >
                {plan.summary}
              </Link>
            </div>
            <div className="text-fg-muted flex flex-wrap items-center gap-2 text-sm">
              <PlanActorBadge
                actor={plan.actor}
                agentNames={agentNames}
                personName={plan.actorName}
              />
              {plan.destructive ? (
                <Badge tone="danger">Destructive</Badge>
              ) : null}
              {plan.paid ? <Badge tone="flare">Paid</Badge> : null}
              <span className="text-fg font-mono tabular-nums sm:hidden">
                {formatPlanCost(plan.cost)}
              </span>
              <ExpiryCountdown expiresAt={plan.expiresAt} />
              {effects.length > 0 ? (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={detailsId}
                  onClick={() => setOpen(!open)}
                  className="hover:text-fg relative inline-flex cursor-pointer items-center gap-1 py-1 transition-colors"
                >
                  {open ? "Hide details" : "Show details"}
                  <ChevronDown
                    aria-hidden
                    className={cn(
                      "size-3.5 transition-transform",
                      open && "rotate-180",
                    )}
                  />
                </button>
              ) : null}
            </div>
          </div>
          <span className="text-fg hidden shrink-0 text-right font-mono text-sm tabular-nums sm:block">
            {formatPlanCost(plan.cost)}
          </span>
          <ChevronRight
            aria-hidden
            className="text-fg-subtle group-hover:text-fg hidden size-4 shrink-0 transition-colors sm:block"
          />
        </div>
        {onSelectedChange ? (
          expired && !running ? (
            <ExpiredButton size="sm" />
          ) : (
            <ApproveButton plan={plan} instant size="sm" />
          )
        ) : null}
      </div>
      <AnimatePresence initial={false}>
        {open ? (
          <Collapse id={detailsId}>
            <ul className="text-fg-muted flex max-w-prose list-disc flex-col gap-1 pr-4 pb-4 pl-12 text-sm break-words">
              {effects.map((effect) => (
                <li key={effect}>{effect}</li>
              ))}
            </ul>
          </Collapse>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
