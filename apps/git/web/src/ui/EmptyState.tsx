import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export function EmptyState({ title, icon = "dot", children }: { title: string; icon?: IconName; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-panel border border-dashed border-line-strong px-6 py-12 text-center">
      <div aria-hidden className="grid size-10 place-items-center rounded-control border border-line bg-raised/60 text-fg-muted">
        <Icon name={icon} className="size-4" />
      </div>
      <div className="flex max-w-sm flex-col gap-1.5">
        <p className="font-display text-lg font-medium tracking-tight text-fg">{title}</p>
        {children && <div className="text-sm text-fg-muted">{children}</div>}
      </div>
    </div>
  );
}
