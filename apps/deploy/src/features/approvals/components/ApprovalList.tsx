import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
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
import { useRunningPlans } from "~/features/approvals/components/use-approval-run";
import { useBatchApprove } from "~/features/approvals/components/use-batch-approve";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Checkbox } from "~/ui/Checkbox";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { listItem, staggerDelay } from "~/ui/motion-presets";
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
  const plans = withRunningPlans(pending, useRunningPlans());
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  // Plans that left the list (approved elsewhere, expired) drop out of the selection.
  const selected = plans.filter((plan) => checked.has(plan.id));
  const groups = groupPendingPlans(plans);
  const approve = useBatchApprove();
  useResumeAfterReauth<{ planIds: string[] }>(
    trpc.operations.approveMany.mutationKey(),
    (input) =>
      void approve(
        plans.filter((plan) => input.planIds.includes(plan.id)),
      ).catch(() => undefined),
  );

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
          plans.length === 1
            ? "1 plan waiting"
            : `${plans.length} plans waiting`
        }
      />
      <GlassPanel brackets={plans.length > 0} className="overflow-hidden">
        {plans.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={canManage ? "Nothing waits for you" : "Nothing waits"}
            description={
              canManage
                ? "When a member or an agent plans a paid or destructive change, it shows up here."
                : "Paid and destructive changes you ask for wait here until an owner or admin approves them."
            }
          />
        ) : (
          <>
            {canManage && (plans.length > 1 || selected.length > 0) ? (
              <ApprovalBatchBar
                plans={selected}
                waiting={plans.length}
                onSelectAll={(on) =>
                  toggle(
                    plans.map((plan) => plan.id),
                    on,
                  )
                }
                approve={approve}
                onDone={() => setChecked(new Set())}
              />
            ) : null}
            <ul className="divide-line divide-y">
              <AnimatePresence initial>
                {groups.map((group, index) => {
                  const ids = group.plans.map((plan) => plan.id);
                  const first = group.plans[0];
                  return (
                    <motion.li
                      key={group.key}
                      layout="position"
                      variants={listItem}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      transition={{ delay: staggerDelay(index) }}
                    >
                      {canManage && first && group.plans.length > 1 ? (
                        <div className="bg-raised/30 flex items-center gap-3 px-4 py-2 sm:px-5">
                          <Checkbox
                            checked={ids.every((id) => checked.has(id))}
                            indeterminate={
                              ids.some((id) => checked.has(id)) &&
                              !ids.every((id) => checked.has(id))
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
                      ) : null}
                      <ul className="divide-line divide-y">
                        {group.plans.map((plan) => (
                          <li key={plan.id}>
                            <ApprovalRow
                              plan={plan}
                              agentNames={agentNames}
                              selected={checked.has(plan.id)}
                              onSelectedChange={
                                canManage
                                  ? (on) => toggle([plan.id], on)
                                  : undefined
                              }
                            />
                          </li>
                        ))}
                      </ul>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          </>
        )}
      </GlassPanel>
      <ApprovalHistory />
    </div>
  );
}
