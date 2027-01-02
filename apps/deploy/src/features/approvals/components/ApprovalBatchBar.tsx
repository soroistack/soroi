import type { WaitingPlan } from "~/features/approvals/approvals";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatPlanCost } from "~/features/approvals/approvals";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Checkbox } from "~/ui/Checkbox";
import { cn } from "~/ui/class-names";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function countDestructive(plans: WaitingPlan[]) {
  return plans.filter((plan) => plan.destructive).length;
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// Select all waiting plans, then approve or reject the selected ones with one confirmation.
export function ApprovalBatchBar({
  plans,
  waiting,
  onSelectAll,
  approve,
  onRejected,
}: {
  plans: WaitingPlan[];
  waiting: number;
  onSelectAll: (on: boolean) => void;
  approve: (plans: WaitingPlan[]) => Promise<void>;
  onRejected: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const rejectMany = useMutation(trpc.operations.rejectMany.mutationOptions());
  // What the open dialog shows. The selection empties while the dialog closes.
  const [asked, setAsked] = useState(plans);
  const selectedDestructive = countDestructive(plans);
  const destructive = countDestructive(asked);
  const total = {
    monthlyCents: asked.reduce((sum, p) => sum + p.cost.monthlyCents, 0),
    oneOffCents: asked.reduce((sum, p) => sum + (p.cost.oneOffCents ?? 0), 0),
  };

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.operations.pathKey() });

  async function rejectAll() {
    try {
      const results = await rejectMany.mutateAsync({
        planIds: asked.map((plan) => plan.id),
      });
      const failed = results.filter((result) => !result.ok);
      if (failed.length === 0) {
        toast.success(`${plural(results.length, "plan")} rejected.`);
      } else {
        toast.error(failed.map((result) => result.message).join(" "));
      }
      onRejected();
    } catch (error) {
      toast.error(message(error, "Reject failed. Try again."));
    }
    await refresh();
  }

  return (
    <div className="bg-raised/60 flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
      <Checkbox
        checked={waiting > 0 && plans.length === waiting}
        disabled={waiting === 0}
        indeterminate={plans.length > 0 && plans.length < waiting}
        onCheckedChange={(on) => onSelectAll(on)}
        label={
          <span>
            {waiting === 0
              ? "All plans are running"
              : plans.length === 0
                ? `Select ${waiting > 1 ? "all " : ""}${plural(waiting, "plan")}`
                : `${plans.length} of ${plural(waiting, "plan")} selected`}
            {selectedDestructive > 0 ? (
              <span className="text-danger">
                {" "}
                · {selectedDestructive} destructive
              </span>
            ) : null}
          </span>
        }
      />
      <div className={cn("flex gap-2", plans.length === 0 && "sm:invisible")}>
        <ConfirmDialog
          trigger={
            <Button
              variant="ghost"
              disabled={plans.length === 0}
              className="min-w-26 tabular-nums"
            >
              Reject {plans.length || null}
            </Button>
          }
          onOpenChange={(open) => open && setAsked(plans)}
          title={`Reject ${plural(asked.length, "plan")}?`}
          description="Nothing in them runs. Agents must plan the changes again."
          confirmLabel={`Reject ${asked.length}`}
          tone="danger"
          size="md"
          onConfirm={rejectAll}
        >
          <ul className="text-fg flex max-h-64 list-disc flex-col gap-1 overflow-auto pl-4 text-sm">
            {asked.map((plan) => (
              <li key={plan.id}>{plan.summary}</li>
            ))}
          </ul>
        </ConfirmDialog>
        <ConfirmDialog
          trigger={
            <Button
              variant="primary"
              disabled={plans.length === 0}
              className="min-w-30 tabular-nums"
            >
              Approve {plans.length || null}
            </Button>
          }
          onOpenChange={(open) => open && setAsked(plans)}
          title={
            destructive > 0
              ? `Approve ${plural(asked.length, "change")}, ${destructive} destructive?`
              : `Approve ${plural(asked.length, "change")}?`
          }
          description="Soroi Deploy approves all of them, then runs them one after another."
          tone={destructive > 0 ? "danger" : "primary"}
          confirmLabel={`Approve and run ${asked.length}`}
          size="lg"
          onConfirm={() => void approve(asked)}
        >
          <ol className="flex max-h-96 flex-col gap-3 overflow-auto text-sm">
            {asked.map((plan) => (
              <li
                key={plan.id}
                className="bg-raised/50 rounded-control flex flex-col gap-1.5 p-3"
              >
                <div className="flex justify-between gap-3">
                  <span className="text-fg font-medium">{plan.summary}</span>
                  <span className="text-fg-muted shrink-0 font-mono tabular-nums">
                    {formatPlanCost(plan.cost)}
                  </span>
                </div>
                {plan.destructive ? (
                  <Badge tone="danger" className="self-start">
                    Destructive
                  </Badge>
                ) : null}
                <details className="smooth-details">
                  <summary className="text-fg-muted hover:text-fg cursor-pointer">
                    Show details
                  </summary>
                  <ul className="text-fg-muted mt-2 flex list-disc flex-col gap-1 pl-4">
                    {plan.effects.map((effect) => (
                      <li key={effect}>{effect}</li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ol>
          <p className="text-fg-muted text-sm">
            Total:{" "}
            <span className="text-fg font-mono tabular-nums">
              {formatPlanCost(total)}
            </span>
          </p>
        </ConfirmDialog>
      </div>
    </div>
  );
}
