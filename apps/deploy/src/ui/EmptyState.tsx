import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "~/ui/class-names";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  // Usually the primary action, e.g. <Button>Launch server</Button>.
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-4 px-6 py-14 text-center",
        className,
      )}
    >
      <div aria-hidden className="relative grid size-24 place-items-center">
        <div className="border-line-strong absolute inset-0 rounded-full border border-dashed" />
        <div className="absolute inset-0 animate-[spin_14s_linear_infinite] motion-reduce:animate-none">
          <span className="bg-flare absolute top-1/2 -left-[3px] size-1.5 -translate-y-1/2 rounded-full shadow-[0_0_8px_var(--color-flare)]" />
        </div>
        <div className="border-line bg-raised/60 text-fg-muted grid size-12 place-items-center rounded-full border">
          {Icon ? <Icon className="size-5" /> : null}
        </div>
      </div>
      <div className="flex max-w-sm flex-col gap-1.5">
        <h3 className="font-display text-fg text-lg font-medium tracking-tight">
          {title}
        </h3>
        {description ? (
          <p className="text-fg-muted text-sm">{description}</p>
        ) : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
