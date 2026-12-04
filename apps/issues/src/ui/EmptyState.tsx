import type { ReactNode } from "react";
import type { IconName } from "~/ui/Icon";
import { Icon } from "~/ui/Icon";

export function EmptyState({
  title,
  icon = "dot",
  children,
  action,
}: {
  title: string;
  icon?: IconName;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-panel bg-raised/30 flex flex-col items-center gap-4 px-6 py-12 text-center">
      <div
        aria-hidden
        className="rounded-control bg-raised text-fg-muted grid size-10 place-items-center"
      >
        <Icon name={icon} className="size-4" />
      </div>
      <div className="flex max-w-sm flex-col gap-1.5">
        <p className="font-display text-fg text-lg font-medium tracking-tight">
          {title}
        </p>
        {children && <div className="text-fg-muted text-sm">{children}</div>}
      </div>
      {action}
    </div>
  );
}
