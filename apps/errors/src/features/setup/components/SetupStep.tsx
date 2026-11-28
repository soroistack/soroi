import type { ReactNode } from "react";
import { Badge } from "~/ui/Badge";

export function SetupStep({
  title,
  badge,
  children,
}: {
  title: string;
  badge: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-panel border-line bg-surface shadow-highlight flex flex-col gap-3 border p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-medium">{title}</h2>
        <Badge>{badge}</Badge>
      </div>
      {children}
    </section>
  );
}
