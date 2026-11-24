import type { ReactNode } from "react";

// id names the heading, so a section can point aria-labelledby at it.
export function SectionHeader({
  id,
  title,
  description,
  action,
}: {
  id?: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id={id} className="text-fg text-base font-semibold">
          {title}
        </h2>
        {description && (
          <p className="text-fg-muted max-w-prose text-sm">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}
