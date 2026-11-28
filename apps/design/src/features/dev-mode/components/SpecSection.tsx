import type { ReactNode } from "react";

export function SpecSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-line flex flex-col gap-1 border-b px-2 py-3">
      <div className="flex h-6 items-center justify-between px-2">
        <h3 className="text-fg-subtle text-2xs font-semibold tracking-wide uppercase">
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}
