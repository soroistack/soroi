import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "../theme/class-names";

export interface Step {
  label: ReactNode;
  description?: ReactNode;
}

interface StepperProps {
  steps: readonly Step[];
  // Zero-based index of the current step. Steps before it show as done.
  current: number;
  className?: string;
}

// Progress through fixed stages, e.g. a job: before, during, payment, done.
export function Stepper({ steps, current, className }: StepperProps) {
  return (
    <ol className={cn("flex flex-col gap-3 md:flex-row md:gap-2", className)}>
      {steps.map((step, index) => {
        const state = index < current ? "done" : index === current ? "current" : "upcoming";
        return (
          <li
            key={index}
            aria-current={state === "current" ? "step" : undefined}
            className="flex flex-1 items-start gap-3 md:flex-col md:gap-2"
          >
            <div className="flex items-center gap-2 md:w-full">
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                  state === "done" && "bg-accent text-accent-fg",
                  state === "current" && "border-accent text-accent border-2",
                  state === "upcoming" && "border-line-strong text-fg-subtle border",
                )}
              >
                {state === "done" ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
              </span>
              {index < steps.length - 1 ? (
                <span
                  className={cn(
                    "hidden h-0.5 flex-1 rounded-full md:block",
                    index < current ? "bg-accent" : "bg-line",
                  )}
                />
              ) : null}
            </div>
            <div className="flex flex-col gap-0.5">
              <span className={cn("text-sm font-medium", state === "upcoming" && "text-fg-muted")}>
                {step.label}
              </span>
              {step.description ? (
                <span className="text-fg-subtle text-xs">{step.description}</span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
