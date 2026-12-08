import type { ReactNode } from "react";

// The landing pages' section layout: the heading in the first third, the content beside it.
export function PageSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3 lg:gap-16">
      <h2 className="font-display text-2xl font-medium tracking-tight">
        {title}
      </h2>
      <div className="min-w-0 lg:col-span-2">{children}</div>
    </section>
  );
}
