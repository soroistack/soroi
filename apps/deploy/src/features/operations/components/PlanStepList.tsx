import type { MessageKey } from "~/features/i18n/messages";
import type {
  PlanProgress,
  PlanStepProgress,
} from "~/features/operations/components/plan-progress";
import { motion } from "motion/react";
import { commandLabel } from "~/features/operations/components/plan-progress";
import { StepMarker } from "~/features/operations/components/StepMarker";
import { cn } from "~/ui/class-names";
import { listItem } from "~/ui/motion-presets";
import { ProgressBar } from "~/ui/ProgressBar";
import { useT } from "~/features/i18n/use-t";

const STATUS_LABELS: Record<PlanStepProgress["status"], MessageKey> = {
  pending: "operations.planStepList.waiting",
  running: "operations.planStepList.working",
  done: "operations.planStepList.done",
  failed: "operations.planStepList.failed",
  skipped: "operations.planStepList.skipped",
};

interface PlanStepListProps {
  progress: Pick<PlanProgress, "steps" | "actions">;
  className?: string;
}

// The steps of a plan bundle with their live status. A running step shows its Hetzner actions.
export function PlanStepList({ progress, className }: PlanStepListProps) {
  const t = useT();
  return (
    <motion.ol
      initial="hidden"
      animate="visible"
      transition={{ staggerChildren: 0.035 }}
      className={cn("flex flex-col gap-3", className)}
      aria-live="polite"
    >
      {progress.steps.map((step) => {
        const actions = progress.actions.filter(
          (action) => action.stepPosition === step.position,
        );
        return (
          <motion.li
            key={step.position}
            variants={listItem}
            className="flex gap-3"
          >
            <StepMarker status={step.status} />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span
                  className={cn(
                    "text-sm",
                    step.status === "skipped" ? "text-fg-subtle" : "text-fg",
                  )}
                >
                  {step.summary}
                </span>
                <span className="text-fg-subtle text-xs">
                  {t(STATUS_LABELS[step.status])}
                </span>
              </div>
              {step.status === "running" || step.status === "done"
                ? actions
                    .filter((action) => action.status !== "success")
                    .map((action) => (
                      <ProgressBar
                        key={action.id}
                        label={commandLabel(action.command)}
                        value={action.progress}
                        tone={action.status === "error" ? "danger" : "flare"}
                        showValue
                      />
                    ))
                : null}
              {step.error ? (
                <p className="text-danger text-[0.8125rem]" role="alert">
                  {step.error}
                </p>
              ) : null}
            </div>
          </motion.li>
        );
      })}
    </motion.ol>
  );
}
