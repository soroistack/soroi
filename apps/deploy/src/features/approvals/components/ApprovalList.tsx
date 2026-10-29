import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  formatMonthlyCents,
  PENDING_REFETCH_MS,
} from "~/features/approvals/approvals";
import { ExpiryCountdown } from "~/features/approvals/components/ExpiryCountdown";
import { PlanActorBadge } from "~/features/approvals/components/PlanActorBadge";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { listItem, staggerDelay } from "~/ui/motion-presets";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";

export function ApprovalList() {
  const trpc = useTRPC();
  const { data: plans } = useSuspenseQuery(
    trpc.operations.listPending.queryOptions(undefined, {
      refetchInterval: PENDING_REFETCH_MS,
    }),
  );
  const { data: agentNames } = useSuspenseQuery(
    trpc.mcp.agentNames.queryOptions(),
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Approvals"
        description="Changes that wait for a person. Agents and the assistant can plan paid or destructive changes, but only you can approve them."
        meta={
          plans.length === 1
            ? "1 plan waiting"
            : `${plans.length} plans waiting`
        }
      />
      <GlassPanel brackets={plans.length > 0} className="overflow-hidden">
        {plans.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="Nothing waits for you"
            description="When an agent plans a paid or destructive change, it shows up here."
          />
        ) : (
          <ul className="divide-line divide-y">
            <AnimatePresence initial>
              {plans.map((plan, index) => (
                <motion.li
                  key={plan.id}
                  layout
                  variants={listItem}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  transition={{ delay: staggerDelay(index) }}
                >
                  <Link
                    to="/approvals/$planId"
                    params={{ planId: plan.id }}
                    className="group hover:bg-raised/50 flex items-center gap-4 px-4 py-4 transition-colors sm:px-5"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusDot
                          status="pending_approval"
                          showLabel={false}
                        />
                        <span className="text-fg truncate font-medium">
                          {plan.summary}
                        </span>
                      </div>
                      <div className="text-fg-muted flex flex-wrap items-center gap-2 text-[0.8125rem]">
                        <PlanActorBadge
                          actor={plan.actor}
                          agentNames={agentNames}
                        />
                        {plan.destructive ? (
                          <Badge tone="danger">Destructive</Badge>
                        ) : null}
                        {plan.paid ? <Badge tone="flare">Paid</Badge> : null}
                        <ExpiryCountdown expiresAt={plan.expiresAt} />
                      </div>
                    </div>
                    <span className="text-fg shrink-0 text-right font-mono text-sm tabular-nums">
                      {formatMonthlyCents(plan.cost.monthlyCents)}
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="text-fg-subtle group-hover:text-fg size-4 shrink-0 transition-colors"
                    />
                  </Link>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </GlassPanel>
    </div>
  );
}
