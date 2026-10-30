import type { DemoStep } from "~/features/landing/demo-plan";
import { Check } from "lucide-react";
import { motion } from "motion/react";
import { formatCents } from "~/features/billing/format-money";
import { cn } from "~/ui/class-names";
import { duration, ease } from "~/ui/motion-presets";

export type StepStatus = "planned" | "running" | "done";

const STATUS_LABEL: Record<StepStatus, string> = {
  planned: "Planned",
  running: "In progress",
  done: "Done",
};

export function DemoStepRow({
  step,
  status,
}: {
  step: DemoStep;
  status: StepStatus;
}) {
  return (
    <motion.li
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.slow, ease: ease.out }}
      className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-start gap-x-3 py-3"
    >
      <span className="relative mt-0.5 grid size-5 place-items-center">
        <span
          className={cn(
            "absolute inset-0 rounded-full border transition-[border-color,background-color] duration-200",
            status === "planned" && "border-line-strong",
            status === "running" && "border-flare/60",
            status === "done" && "border-ion/60 bg-ion/15",
          )}
        />
        {status === "running" ? (
          <span className="bg-flare status-pulse-fast size-2 rounded-full" />
        ) : null}
        {status === "done" ? (
          <motion.span
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: duration.base, ease: ease.out }}
            className="text-ion grid place-items-center"
          >
            <Check className="size-3" strokeWidth={3} />
          </motion.span>
        ) : null}
        <span className="sr-only">{STATUS_LABEL[status]}</span>
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-fg font-medium">{step.title}</span>
        <span className="text-fg-muted text-sm">{step.detail}</span>
      </span>
      <span
        className={cn(
          "pt-0.5 text-right font-mono text-sm tabular-nums",
          step.monthlyCents > 0 ? "text-fg" : "text-fg-subtle",
        )}
      >
        {step.monthlyCents > 0
          ? `${formatCents(step.monthlyCents)}/mo`
          : "Included"}
      </span>
    </motion.li>
  );
}
