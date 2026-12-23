import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function InfoRow({
  icon: Icon,
  title,
  lines = [],
  action,
}: {
  icon: LucideIcon;
  title: string;
  lines?: (string | null)[];
  action?: ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon className="text-fg-subtle mt-0.5 size-4 shrink-0" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-medium break-words">{title}</p>
        {lines.filter(Boolean).map((line) => (
          <p key={line} className="text-fg-muted text-caption">
            {line}
          </p>
        ))}
        {action ? <div className="mt-1">{action}</div> : null}
      </div>
    </div>
  );
}
