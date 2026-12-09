import type { LaunchOutcome } from "~/features/projects/launch-outcome";
import { useSubscription } from "@trpc/tanstack-react-query";
import { useMessage } from "~/features/i18n/message-catalog";
import { useT } from "~/features/i18n/use-t";
import { PlanStepList } from "~/features/operations/components/PlanStepList";
import { LaunchResult } from "~/features/projects/components/LaunchResult";
import { launchOutcome } from "~/features/projects/launch-outcome";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { ProgressBar } from "~/ui/ProgressBar";

interface LaunchProgressProps {
  planId: string;
  name: string;
  onStartOver: () => void;
  // Called once when the plan has run, e.g. to open the new app's first deploy.
  onFinished?: (outcome: LaunchOutcome) => void;
}

// Live step status while the project is set up, then what was made.
export function LaunchProgress({
  planId,
  name,
  onStartOver,
  onFinished,
}: LaunchProgressProps) {
  const message = useMessage();
  const t = useT();
  const trpc = useTRPC();
  const subscription = useSubscription(
    trpc.operations.watchPlan.subscriptionOptions(
      { planId },
      {
        onData: (event) => {
          if (event.data.status === "executed") {
            onFinished?.(launchOutcome(event.data.steps));
          }
        },
      },
    ),
  );
  const progress = subscription.data?.data;

  if (!progress) {
    return subscription.status === "error" ? (
      <Alert>
        {t("projects.launchProgress.progressIsNotAvailable", {
          message: subscription.error.message,
        })}
      </Alert>
    ) : (
      <ProgressBar
        label={t("projects.launchProgress.connectingToMissionControl")}
      />
    );
  }

  const done = progress.status === "executed";
  const failed =
    progress.status === "failed" ||
    progress.status === "rejected" ||
    progress.status === "expired";
  const finished = progress.steps.filter((step) => step.status === "done");
  const outcome = launchOutcome(progress.steps);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1" aria-live="polite">
        <h2 className="font-display text-fg text-lg font-medium tracking-tight">
          {done
            ? t("projects.launchProgress.ready", { name })
            : failed
              ? t("projects.launchProgress.setupStopped", { name })
              : t("projects.launchProgress.settingUp", { name })}
        </h2>
        <p className="text-fg-muted text-sm">
          {done
            ? t("projects.launchProgress.everythingBelowRunsNow")
            : failed
              ? t("projects.launchProgress.stopped")
              : t("projects.launchProgress.step", {
                  step: Math.min(finished.length + 1, progress.steps.length),
                  total: progress.steps.length,
                })}
        </p>
      </div>
      <PlanStepList progress={progress} />
      {failed && progress.error ? (
        <Alert>{message(progress.error)}</Alert>
      ) : null}
      {done || (failed && finished.length > 0) ? (
        <LaunchResult outcome={outcome} />
      ) : null}
      {done || failed ? (
        <div className="flex justify-end">
          <Button
            variant={done ? "secondary" : "primary"}
            onClick={onStartOver}
          >
            {done
              ? t("projects.launchProgress.setUpAnotherProject")
              : t("projects.launchProgress.startOver")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
