import type { ComponentProps, ReactNode } from "react";
import { cn } from "~/ui/class-names";
import { GlassPanel } from "~/ui/GlassPanel";

type CardProps = Omit<ComponentProps<"section">, "title"> & {
  title?: ReactNode;
  description?: ReactNode;
  // Buttons or links at the right of the header.
  actions?: ReactNode;
  brackets?: boolean;
};

export function Card({
  title,
  description,
  actions,
  brackets,
  className,
  children,
  ...props
}: CardProps) {
  const hasHeader = Boolean(title ?? description ?? actions);

  return (
    <GlassPanel brackets={brackets} className={cn("p-4 sm:p-5", className)}>
      <section className="flex flex-col gap-4" {...props}>
        {hasHeader ? (
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              {title ? (
                <h2 className="text-fg text-base font-semibold">{title}</h2>
              ) : null}
              {description ? (
                <p className="text-fg-muted text-sm">{description}</p>
              ) : null}
            </div>
            {actions ? (
              <div className="flex shrink-0 items-center gap-2">{actions}</div>
            ) : null}
          </header>
        ) : null}
        {children}
      </section>
    </GlassPanel>
  );
}
