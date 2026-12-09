import type { PlanProgress } from "~/features/operations/components/plan-progress";
import { useSubscription } from "@trpc/tanstack-react-query";
import { useT } from "~/features/i18n/use-t";
import {
  commandLabel,
  FINAL_PLAN_STATUSES,
  isProgressSettled,
} from "~/features/operations/components/plan-progress";
import { PlanStepList } from "~/features/operations/components/PlanStepList";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";
import { ProgressBar } from "~/ui/ProgressBar";

interface ActionProgressProps {
  planId: string;
  // Runs once when the plan and all its Hetzner actions have finished.
  onSettled?: (progress: PlanProgress) => void;
  className?: string;
}

// Live progress of a plan's Hetzner actions, streamed from operations.watchPlan.
export function ActionProgress({
  planId,
  onSettled,
  className,
}: ActionProgressProps) {
  const t = useT();
  const trpc = useTRPC();
  const subscription = useSubscription(
    trpc.operations.watchPlan.subscriptionOptions(
      { planId },
      {
        onData: (event) => {
          if (isProgressSettled(event.data)) onSettled?.(event.data);
        },
      },
    ),
  );
  const progress = subscription.data?.data;

  if (subscription.status === "error" && !progress) {
    return (
      <p className={cn("text-danger text-sm", className)} role="alert">
        {t("operations.actionProgress.progressIsNotAvailable", {
          message: subscription.error.message,
        })}
      </p>
    );
  }

  if (!progress) {
    return (
      <ProgressBar
        className={className}
        label={t("operations.actionProgress.connectingToMissionControl")}
        showValue
      />
    );
  }

  if (progress.steps.length > 0) {
    return (
      <div className={cn("flex flex-col gap-3", className)}>
        <PlanStepList progress={progress} />
        {progress.status === "failed" && progress.error ? (
          <p className="text-danger text-sm" role="alert">
            {progress.error}
          </p>
        ) : null}
      </div>
    );
  }

  const waiting =
    progress.actions.length === 0 && !FINAL_PLAN_STATUSES.has(progress.status);

  return (
    <div className={cn("flex flex-col gap-3", className)} aria-live="polite">
      {waiting ? (
        <ProgressBar label={progress.summary} showValue tone="flare" />
      ) : null}
      {progress.actions.map((action) => (
        <div key={action.id} className="flex flex-col gap-1">
          <ProgressBar
            label={commandLabel(action.command)}
            value={action.status === "success" ? 100 : action.progress}
            tone={
              action.status === "error"
                ? "danger"
                : action.status === "success"
                  ? "ion"
                  : "flare"
            }
            showValue
          />
          {action.error ? (
            <p className="text-danger text-[0.8125rem]" role="alert">
              {action.error.message}
            </p>
          ) : null}
        </div>
      ))}
      {progress.status === "failed" && progress.error ? (
        <p className="text-danger text-sm" role="alert">
          {progress.error}
        </p>
      ) : null}
    </div>
  );
}
