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
    <section className="flex flex-col gap-4 py-8 first:pt-0 last:pb-0">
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
