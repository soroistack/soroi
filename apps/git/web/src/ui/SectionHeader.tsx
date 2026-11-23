import type { ReactNode } from "react";

export function SectionHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-base font-semibold text-fg">{title}</h2>
        {description && <p className="max-w-prose text-sm text-fg-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
