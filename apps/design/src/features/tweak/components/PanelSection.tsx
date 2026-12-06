import type { ReactNode } from "react";

export function PanelSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 px-4 py-3">
      <h3 className="text-fg-subtle text-2xs font-medium tracking-wide uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}
