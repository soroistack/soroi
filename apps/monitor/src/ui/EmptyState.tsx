import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "~/ui/class-names";

export function EmptyState({
  icon: Icon,
  title,
  children,
  detail,
  actions,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  // Wider than the text, e.g. a code block.
  detail?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-panel bg-surface flex flex-col items-center gap-4 px-6 py-14 text-center",
        className,
      )}
    >
      <span className="bg-raised text-fg-muted grid size-11 place-items-center rounded-full">
        <Icon className="size-5" />
      </span>
      <div className="flex max-w-md flex-col gap-1.5">
        <p className="font-display text-lg font-medium tracking-tight">
          {title}
        </p>
        {children ? (
          <div className="text-fg-muted text-sm leading-6">{children}</div>
        ) : null}
      </div>
      {detail ? (
        <div className="w-full max-w-2xl text-left">{detail}</div>
      ) : null}
      {actions ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
