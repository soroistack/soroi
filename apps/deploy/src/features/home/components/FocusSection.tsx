import type { ReactNode } from "react";

// A titled group of rows in the orbit map's detail card.
export function FocusSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-fg-muted text-sm font-medium">{title}</h3>
      {children}
    </section>
  );
}
