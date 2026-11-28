import type { ReactNode } from "react";

export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-panel border-line bg-surface shadow-highlight flex flex-col gap-4 border p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-base font-medium tracking-tight">
          {title}
        </h2>
        {description ? (
          <p className="text-fg-muted text-sm">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}
