import { cn } from "@soroi/ui";
import { statusName } from "~/features/reference/statuses";

export function StatusLine({ status }: { status: number }) {
  return (
    <span className="inline-flex items-baseline gap-2">
      <span
        className={cn(
          "font-mono text-sm font-semibold",
          status < 300 ? "text-add" : status < 400 ? "text-accent" : "text-del",
        )}
      >
        {status}
      </span>
      <span className="text-fg-muted text-caption">{statusName(status)}</span>
    </span>
  );
}
