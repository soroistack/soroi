import type { ReactNode } from "react";

export function AccountPoint({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-4">
      <span className="text-fg-subtle w-4 shrink-0 pt-px font-mono text-sm">
        {number}
      </span>
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">{title}</h3>
        <p className="text-fg-muted text-sm leading-6">{children}</p>
      </div>
    </li>
  );
}
