import type { ReactNode } from "react";

export function OverviewSection({
  id,
  title,
  count,
  hint,
  action,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-6 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline gap-3">
            <h2 className="text-fg text-lg font-semibold tracking-tight">
              {title}
            </h2>
            {count !== undefined ? (
              <span className="text-fg-subtle font-mono text-xs tabular-nums">
                {count}
              </span>
            ) : null}
          </div>
          {hint ? (
            <p className="text-fg-muted text-caption max-w-prose">{hint}</p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
