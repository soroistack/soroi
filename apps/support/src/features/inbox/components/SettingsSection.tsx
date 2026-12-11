import type { ReactNode } from "react";

export function SettingsSection({
  title,
  text,
  children,
}: {
  title: string;
  text?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="bg-surface/70 rounded-panel flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {text ? <p className="text-fg-muted text-sm">{text}</p> : null}
      </div>
      {children}
    </section>
  );
}
