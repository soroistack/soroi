import type { ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "~/ui/class-names";
import { duration, ease } from "~/ui/motion-presets";

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  // Small line above the actions, e.g. counts or an ID.
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  meta,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <motion.header
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.slow, ease: ease.out }}
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-2">
        <h1 className="font-display text-fg text-[1.625rem] leading-tight font-medium tracking-tight sm:text-[2.25rem]">
          {title}
        </h1>
        {description ? (
          <p className="text-fg-muted max-w-[64ch] text-[0.9375rem]">
            {description}
          </p>
        ) : null}
        {meta ? (
          <div className="text-fg-subtle font-mono text-xs">{meta}</div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </motion.header>
  );
}
