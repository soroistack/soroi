import type { ReactNode } from "react";
import { panel } from "~/ui/panel";

export function StatTile({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: ReactNode;
}) {
  return (
    <div className={`${panel} flex flex-col gap-1.5 p-4 sm:p-5`}>
      <span className="text-fg-muted text-sm">{label}</span>
      <span className="font-display text-title font-medium tracking-tight tabular-nums">
        {value}
      </span>
      <span className="text-fg-subtle flex min-h-5 items-center text-sm">
        {detail}
      </span>
    </div>
  );
}
