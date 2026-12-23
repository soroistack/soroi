import type { ReactNode } from "react";

export function IssueProperty({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-fg-subtle px-2.5 pt-1 text-xs">{name}</span>
      {children}
    </div>
  );
}
