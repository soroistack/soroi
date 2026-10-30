import type { LaunchOutcome } from "~/features/projects/launch-outcome";
import { useEffect, useRef } from "react";
import { useSubscription } from "@trpc/tanstack-react-query";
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
  const trpc = useTRPC();
  const subscription = useSubscription(
    trpc.operations.watchPlan.subscriptionOptions({ planId }),
  );
  const progress = subscription.data?.data;
  const executed = progress?.status === "executed";
  const steps = progress?.steps;

  const reported = useRef(false);

  useEffect(() => {
    if (!executed || !steps || !onFinished || reported.current) return;
    reported.current = true;
    onFinished(launchOutcome(steps));
  }, [executed, steps, onFinished]);

  if (!progress) {
    return subscription.status === "error" ? (
      <Alert>Progress is not available: {subscription.error.message}</Alert>
    ) : (
      <ProgressBar label="Connecting to mission control" />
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
            ? `${name} is ready`
            : failed
              ? `Setting up ${name} stopped`
              : `Setting up ${name}`}
        </h2>
        <p className="text-fg-muted text-sm">
          {done
            ? "Everything below runs now. The server finishes booting in a minute."
            : failed
              ? "Orbit stopped at the failed step and kept what the earlier steps made. Nothing was undone."
              : `Step ${Math.min(finished.length + 1, progress.steps.length)} of ${progress.steps.length}. You can leave this page: setup goes on.`}
        </p>
      </div>
      <PlanStepList progress={progress} />
      {failed && progress.error ? <Alert>{progress.error}</Alert> : null}
      {done || (failed && finished.length > 0) ? (
        <LaunchResult outcome={outcome} />
      ) : null}
      {done || failed ? (
        <div className="flex justify-end">
          <Button
            variant={done ? "secondary" : "primary"}
            onClick={onStartOver}
          >
            {done ? "Set up another project" : "Start over"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
