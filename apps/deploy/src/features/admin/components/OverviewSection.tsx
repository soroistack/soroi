import type { ReactNode } from "react";

interface OverviewSectionProps {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}

export function OverviewSection({
  id,
  title,
  description,
  children,
}: OverviewSectionProps) {
  return (
    <section aria-labelledby={id} className="flex scroll-mt-6 flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2
          id={id}
          className="font-display text-fg text-xl font-medium tracking-tight"
        >
          {title}
        </h2>
        {description ? (
          <p className="text-fg-muted text-sm">{description}</p>
        ) : null}
      </header>
      {children}
    </section>
  );
}
