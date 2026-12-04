import type { ReactNode } from "react";

export function SectionHeading({
  title,
  action,
}: {
  title: string;
  action: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between pr-1 pl-2">
      <h2 className="text-fg-subtle text-2xs font-semibold tracking-wide uppercase">
        {title}
      </h2>
      {action}
    </div>
  );
}
