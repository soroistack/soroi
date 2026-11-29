import type { ReactNode } from "react";
import { cn } from "~/ui/class-names";

// A settings group: a heading, one line of help and a panel of rows.
export function Section({
  title,
  description,
  actions,
  tone = "default",
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  tone?: "default" | "danger";
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-display text-base font-medium tracking-tight">
            {title}
          </h2>
          {description ? (
            <p className="text-fg-muted max-w-xl text-sm">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex items-center gap-2">{actions}</div>
        ) : null}
      </div>
      <div
        className={cn(
          "rounded-panel bg-surface shadow-highlight divide-line flex flex-col divide-y border",
          tone === "danger" ? "border-danger/30" : "border-line",
        )}
      >
        {children}
      </div>
    </section>
  );
}
