import type { ReactNode } from "react";
import { sectionTitle } from "~/features/editor/inspector-classes";

export function InspectorSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="border-line flex flex-col gap-2 border-b px-3 py-3">
      <div className="flex h-6 items-center justify-between">
        <h3 className={sectionTitle}>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
