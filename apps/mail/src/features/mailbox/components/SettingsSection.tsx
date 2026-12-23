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
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        {text ? <p className="text-fg-muted max-w-2xl">{text}</p> : null}
      </div>
      {children}
    </section>
  );
}
