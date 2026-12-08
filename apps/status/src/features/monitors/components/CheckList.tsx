import { cn } from "@soroi/ui";
import { useZone } from "~/features/session/components/use-zone";
import { dateTime } from "~/features/time/format";

type Check = {
  id: number;
  checkedAt: Date;
  result: string;
  state: string;
  statusCode: number | null;
  responseMs: number | null;
  error: string | null;
};

const RESULT: Record<string, { label: string; className: string }> = {
  up: { label: "OK", className: "text-state-ok" },
  slow: { label: "Slow", className: "text-state-warn" },
  fail: { label: "Failed", className: "text-state-down" },
};

export function CheckList({ checks }: { checks: Check[] }) {
  const zone = useZone();
  if (checks.length === 0) {
    return <p className="text-fg-muted">No checks yet.</p>;
  }
  return (
    <ul className="rounded-panel bg-surface/70 flex flex-col py-2">
      {checks.map((item) => {
        const result = RESULT[item.result] ?? RESULT.fail!;
        return (
          <li
            key={item.id}
            className="text-caption grid grid-cols-[7rem_3.5rem_1fr] items-baseline gap-x-4 px-5 py-1.5 sm:grid-cols-[8rem_3.5rem_4.5rem_1fr]"
          >
            <span className="text-fg-muted tabular-nums">
              {dateTime(item.checkedAt, zone)}
            </span>
            <span className={cn("font-medium", result.className)}>
              {result.label}
            </span>
            <span className="text-fg-muted tabular-nums max-sm:hidden">
              {item.responseMs !== null ? `${item.responseMs} ms` : ""}
            </span>
            <span className="text-fg-muted min-w-0 truncate">
              {item.error ?? (item.statusCode ? `HTTP ${item.statusCode}` : "")}
              {item.state === "maintenance" ? " (maintenance)" : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
