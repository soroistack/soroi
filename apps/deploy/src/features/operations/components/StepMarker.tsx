import type { PlanStepProgress } from "~/features/operations/components/plan-progress";
import { Check, Minus, X } from "lucide-react";
import { cn } from "~/ui/class-names";

// The round marker in front of a bundle step: empty, pulsing, done, failed or skipped.
export function StepMarker({ status }: { status: PlanStepProgress["status"] }) {
  const base =
    "grid size-6 shrink-0 place-items-center rounded-full border text-[0.6875rem]";
  switch (status) {
    case "done":
      return (
        <span className={cn(base, "border-ion/50 bg-ion/15 text-ion")}>
          <Check className="size-3.5" />
        </span>
      );
    case "failed":
      return (
        <span className={cn(base, "border-danger/50 bg-danger/15 text-danger")}>
          <X className="size-3.5" />
        </span>
      );
    case "skipped":
      return (
        <span className={cn(base, "border-line-strong text-fg-subtle")}>
          <Minus className="size-3.5" />
        </span>
      );
    case "running":
      return (
        <span
          className={cn(
            base,
            "border-flare/60 bg-flare/15 text-flare status-pulse-fast",
          )}
        />
      );
    case "pending":
      return <span className={cn(base, "border-line-strong")} />;
  }
}
