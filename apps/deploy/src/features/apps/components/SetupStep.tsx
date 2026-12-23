import type { ReactNode } from "react";

export function SetupStep({
  number,
  title,
  description,
  children,
}: {
  number: number;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-3">
      <span className="bg-raised text-fg flex size-6 items-center justify-center rounded-full font-mono text-xs">
        {number}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="text-fg text-sm font-semibold">{title}</h3>
        {description ? (
          <p className="text-fg-muted text-sm">{description}</p>
        ) : null}
      </div>
      {children ? (
        <div className="col-start-2 flex min-w-0 flex-col gap-3">
          {children}
        </div>
      ) : null}
    </li>
  );
}
