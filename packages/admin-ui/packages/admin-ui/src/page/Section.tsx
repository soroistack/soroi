import type { ReactNode } from "react";
import { cn } from "../theme/class-names";

interface SectionProps {
  title: ReactNode;
  description?: ReactNode;
  // At the right of the title, e.g. a link "All bookings".
  action?: ReactNode;
  // "side" puts the title left of the content on wide screens, like a settings page.
  layout?: "stacked" | "side";
  children: ReactNode;
  className?: string;
}

// A titled group of cards on a page, e.g. a dashboard block or a settings group.
export function Section({
  title,
  description,
  action,
  layout = "stacked",
  children,
  className,
}: SectionProps) {
  return (
    <section
      className={cn(
        "flex flex-col gap-3",
        layout === "side" &&
          "lg:grid lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-10",
        className,
      )}
    >
      <div
        className={cn(
          "flex items-end justify-between gap-4",
          layout === "side" && "lg:flex-col lg:items-start lg:justify-start lg:self-start",
        )}
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          {description ? (
            <p className="text-fg-muted text-sm">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}
