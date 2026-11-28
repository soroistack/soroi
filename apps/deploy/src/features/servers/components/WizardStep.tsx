import type { ReactNode } from "react";
import { motion } from "motion/react";
import { GlassPanel } from "~/ui/GlassPanel";
import { duration, ease, staggerDelay } from "~/ui/motion-presets";

interface WizardStepProps {
  step: number;
  title: string;
  description?: ReactNode;
  // Shown at the right of the title, e.g. the current choice.
  aside?: ReactNode;
  children: ReactNode;
}

export function WizardStep({
  step,
  title,
  description,
  aside,
  children,
}: WizardStepProps) {
  const headingId = `launch-step-${step}`;
  return (
    <motion.section
      aria-labelledby={headingId}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: duration.slow,
        ease: ease.out,
        delay: staggerDelay(step - 1),
      }}
    >
      <GlassPanel className="flex flex-col gap-4 p-4 sm:p-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="border-line-strong text-fg-muted mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border font-mono text-xs">
              {step}
            </span>
            <div className="flex flex-col gap-1">
              <h2 id={headingId} className="text-fg text-base font-semibold">
                {title}
              </h2>
              {description ? (
                <p className="text-fg-muted text-sm">{description}</p>
              ) : null}
            </div>
          </div>
          {aside ? (
            <div className="text-fg-subtle font-mono text-xs">{aside}</div>
          ) : null}
        </header>
        {children}
      </GlassPanel>
    </motion.section>
  );
}
