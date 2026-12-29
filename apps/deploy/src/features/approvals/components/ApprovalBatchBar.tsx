import type { Plan } from "~/features/operations/operations";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  formatPlanCost,
  splitForBatchApprove,
} from "~/features/approvals/approvals";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Checkbox } from "~/ui/Checkbox";
import { cn } from "~/ui/class-names";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// Select all waiting plans, then approve or reject the selected ones with one confirmation. Approve
// leaves destructive plans out: each of those is read and approved on its own page.
export function ApprovalBatchBar({
  plans,
  waiting,
  onSelectAll,
  approve,
  onDone,
}: {
  plans: Plan[];
  waiting: number;
  onSelectAll: (on: boolean) => void;
  approve: (plans: Plan[]) => Promise<void>;
  onDone: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const rejectMany = useMutation(trpc.operations.rejectMany.mutationOptions());
  // What the open dialog shows. The selection empties while the dialog closes.
  const [asked, setAsked] = useState(plans);
  const selected = splitForBatchApprove(plans);
  const { approvable, destructive } = splitForBatchApprove(asked);
  const total = {
    monthlyCents: approvable.reduce((sum, p) => sum + p.cost.monthlyCents, 0),
    oneOffCents: approvable.reduce(
      (sum, p) => sum + (p.cost.oneOffCents ?? 0),
      0,
    ),
  };

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.operations.pathKey() });

  async function approveAndRun() {
    await approve(approvable);
    onDone();
  }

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
      onDone();
    } catch (error) {
      toast.error(message(error, "Reject failed. Try again."));
    }
    await refresh();
  }

  return (
    <div className="border-line bg-raised/60 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
      <Checkbox
        checked={plans.length === waiting}
        indeterminate={plans.length > 0 && plans.length < waiting}
        onCheckedChange={(on) => onSelectAll(on)}
        label={
          <span>
            {plans.length === 0
              ? `Select all ${plural(waiting, "plan")}`
              : `${plans.length} of ${plural(waiting, "plan")} selected`}
            {selected.destructive.length > 0 ? (
              <span className="text-fg-muted">
                {" "}
                · destructive plans are approved one at a time
              </span>
            ) : null}
          </span>
        }
      />
      <div
        className={cn(
          "flex gap-2",
          plans.length === 0 && "hidden sm:invisible sm:flex",
        )}
      >
        <ConfirmDialog
          trigger={<Button variant="ghost">Reject {plans.length}</Button>}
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
              disabled={selected.approvable.length === 0}
            >
              Approve {selected.approvable.length}
            </Button>
          }
          onOpenChange={(open) => open && setAsked(plans)}
          title={`Approve ${plural(approvable.length, "change")}?`}
          description="Soroi Deploy approves all of them, then runs them one after another."
          confirmLabel={`Approve and run ${approvable.length}`}
          size="lg"
          onConfirm={approveAndRun}
        >
          <ol className="flex max-h-96 flex-col gap-3 overflow-auto text-sm">
            {approvable.map((plan) => (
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
                <details className="group">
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
          {destructive.length > 0 ? (
            <Alert tone="info">
              {plural(destructive.length, "destructive plan")} left out:{" "}
              {destructive.map((plan) => plan.summary).join("; ")}. Open each
              one to approve it on its own.
            </Alert>
          ) : null}
        </ConfirmDialog>
      </div>
    </div>
  );
}
