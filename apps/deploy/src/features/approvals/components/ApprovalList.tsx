import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import {
  describePlanActor,
  groupPendingPlans,
  PENDING_REFETCH_MS,
  withRunningPlans,
} from "~/features/approvals/approvals";
import { ApprovalBatchBar } from "~/features/approvals/components/ApprovalBatchBar";
import { ApprovalHistory } from "~/features/approvals/components/ApprovalHistory";
import { ApprovalRow } from "~/features/approvals/components/ApprovalRow";
import {
  useClearApproving,
  useRunningPlanIds,
  useRunningPlans,
} from "~/features/approvals/components/use-approval-run";
import { useBatchApprove } from "~/features/approvals/components/use-batch-approve";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Checkbox } from "~/ui/Checkbox";
import { cn } from "~/ui/class-names";
import { Collapse } from "~/ui/Collapse";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

export function ApprovalList() {
  const trpc = useTRPC();
  const canManage = useCanManage();
  const { data: pending } = useSuspenseQuery(
    trpc.operations.listPending.queryOptions(undefined, {
      refetchInterval: PENDING_REFETCH_MS,
    }),
  );
  const { data: agentNames } = useSuspenseQuery(
    trpc.mcp.agentNames.queryOptions(),
  );
  const runningIds = useRunningPlanIds();
  const plans = withRunningPlans(pending, useRunningPlans());
  const waiting = plans.filter((plan) => !runningIds.has(plan.id));
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  // Plans that left the list (approved elsewhere, expired) drop out of the selection.
  const selected = waiting.filter((plan) => checked.has(plan.id));
  const approve = useBatchApprove();
  useResumeAfterReauth<{ planIds: string[] }>(
    trpc.operations.approveMany.mutationKey(),
    (input) =>
      void approve(plans.filter((plan) => input.planIds.includes(plan.id))),
  );
  useClearApproving();

  function toggle(ids: string[], on: boolean) {
    setChecked((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Approvals"
        meta={
          waiting.length === 1
            ? "1 plan waiting"
            : `${waiting.length} plans waiting`
        }
      />
      <GlassPanel brackets={plans.length > 0} className="overflow-hidden">
        <AnimatePresence initial={false}>
          {canManage && plans.length > 1 ? (
            <Collapse>
              <ApprovalBatchBar
                plans={selected}
                waiting={waiting.length}
                onSelectAll={(on) =>
                  toggle(
                    waiting.map((plan) => plan.id),
                    on,
                  )
                }
                approve={approve}
                onRejected={() => setChecked(new Set())}
              />
            </Collapse>
          ) : null}
        </AnimatePresence>
        <ul className="-mt-px">
          <AnimatePresence initial={false}>
            {groupPendingPlans(plans).flatMap((group) => {
              const first = group.plans[0];
              const headed =
                canManage && first !== undefined && group.plans.length > 1;
              const ids = group.plans
                .filter((plan) => !runningIds.has(plan.id))
                .map((plan) => plan.id);
              const all = ids.length > 0 && ids.every((id) => checked.has(id));
              return [
                headed ? (
                  <Collapse as="li" key={group.key}>
                    <div className="border-line bg-raised/30 flex items-center gap-3 border-t px-4 py-2 sm:px-5">
                      <Checkbox
                        checked={all}
                        disabled={ids.length === 0}
                        indeterminate={
                          !all && ids.some((id) => checked.has(id))
                        }
                        onCheckedChange={(on) => toggle(ids, on)}
                        label={
                          <span className="text-fg-muted text-sm">
                            {group.plans.length} plans from{" "}
                            {describePlanActor(
                              first.actor,
                              agentNames,
                              first.actorName,
                            )}
                            {" · "}
                            <code className="font-mono text-xs">
                              {first.operation}
                            </code>
                          </span>
                        }
                      />
                    </div>
                  </Collapse>
                ) : null,
                ...group.plans.map((plan) => (
                  <Collapse as="li" key={plan.id}>
                    <div
                      className={cn(
                        "border-t",
                        headed && plan === first
                          ? "border-transparent"
                          : "border-line",
                      )}
                    >
                      <ApprovalRow
                        plan={plan}
                        agentNames={agentNames}
                        running={runningIds.has(plan.id)}
                        selected={checked.has(plan.id)}
                        onSelectedChange={
                          canManage ? (on) => toggle([plan.id], on) : undefined
                        }
                      />
                    </div>
                  </Collapse>
                )),
              ];
            })}
          </AnimatePresence>
        </ul>
        <AnimatePresence initial={false}>
          {plans.length === 0 ? (
            <Collapse>
              <EmptyState
                icon={ShieldCheck}
                title={canManage ? "Nothing waits for you" : "Nothing waits"}
                description={
                  canManage
                    ? "When a member or an agent plans a paid or destructive change, it shows up here."
                    : "Paid and destructive changes you ask for wait here until an owner or admin approves them."
                }
              />
            </Collapse>
          ) : null}
        </AnimatePresence>
      </GlassPanel>
      <ApprovalHistory />
    </div>
  );
}
