import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";
import { useSubscription } from "@trpc/tanstack-react-query";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";
import { ProgressBar } from "~/ui/ProgressBar";

type PlanProgress =
  inferRouterOutputs<AppRouter>["operations"]["watchPlan"] extends AsyncIterable<
    infer Event
  >
    ? Event extends { data: infer Data }
      ? Data
      : never
    : never;

const FINAL_STATUSES = new Set(["executed", "failed", "rejected", "expired"]);

function isSettled(progress: PlanProgress) {
  return (
    FINAL_STATUSES.has(progress.status) &&
    progress.actions.every((action) => action.status !== "running")
  );
}

// "create_server" becomes "Create server".
function commandLabel(command: string) {
  const words = command.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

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
  const trpc = useTRPC();
  const subscription = useSubscription(
    trpc.operations.watchPlan.subscriptionOptions(
      { planId },
      {
        onData: (event) => {
          if (isSettled(event.data)) onSettled?.(event.data);
        },
      },
    ),
  );
  const progress = subscription.data?.data;

  if (subscription.status === "error" && !progress) {
    return (
      <p className={cn("text-danger text-sm", className)} role="alert">
        Progress is not available: {subscription.error.message}
      </p>
    );
  }

  if (!progress) {
    return (
      <ProgressBar
        className={className}
        label="Connecting to mission control"
        showValue
      />
    );
  }

  const waiting =
    progress.actions.length === 0 && !FINAL_STATUSES.has(progress.status);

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
