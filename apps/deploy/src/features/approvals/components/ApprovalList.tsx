import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  describePlanActor,
  groupPendingPlans,
  PENDING_REFETCH_MS,
} from "~/features/approvals/approvals";
import { ApprovalBatchBar } from "~/features/approvals/components/ApprovalBatchBar";
import { ApprovalRow } from "~/features/approvals/components/ApprovalRow";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Checkbox } from "~/ui/Checkbox";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { listItem, staggerDelay } from "~/ui/motion-presets";
import { PageHeader } from "~/ui/PageHeader";

export function ApprovalList() {
  const t = useT();
  const trpc = useTRPC();
  const { data: plans } = useSuspenseQuery(
    trpc.operations.listPending.queryOptions(undefined, {
      refetchInterval: PENDING_REFETCH_MS,
    }),
  );
  const { data: agentNames } = useSuspenseQuery(
    trpc.mcp.agentNames.queryOptions(),
  );
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  // Plans that left the list (approved elsewhere, expired) drop out of the selection.
  const selected = plans.filter((plan) => checked.has(plan.id));
  const groups = groupPendingPlans(plans);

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
        title={t("approvals.approvalList.approvals")}
        description={t("approvals.approvalList.changesThatWaitFor")}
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
            title={t("approvals.approvalList.nothingWaitsForYou")}
            description={t("approvals.approvalList.whenAnAgentPlans")}
          />
        ) : (
          <>
            {selected.length > 0 ? (
              <ApprovalBatchBar
                plans={selected}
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
                      layout
                      variants={listItem}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      transition={{ delay: staggerDelay(index) }}
                    >
                      {first && group.plans.length > 1 ? (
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
                                {t("approvals.approvalList.plansFrom", {
                                  count: group.plans.length,
                                  describePlanActor: describePlanActor(
                                    first.actor,
                                    agentNames,
                                  ),
                                })}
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
                              onSelectedChange={(on) => toggle([plan.id], on)}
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
    </div>
  );
}
