import type { ReactNode } from "react";
import { formatCount } from "~/ui/format-number";

export interface BarItem {
  key: string;
  label: ReactNode;
  value: number;
  detail?: string;
}

// Rows with a faint bar behind them, sized against the top row.
export function BarList({
  items,
  empty = "No data yet",
}: {
  items: BarItem[];
  empty?: string;
}) {
  if (items.length === 0) {
    return <p className="text-fg-subtle py-6 text-center text-sm">{empty}</p>;
  }
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => (
        <li
          key={item.key}
          className="relative flex h-8 items-center gap-3 px-2"
        >
          <span
            aria-hidden
            className="rounded-chip bg-accent/10 absolute inset-y-0 left-0"
            style={{ width: `${(item.value / max) * 100}%` }}
          />
          <span className="relative min-w-0 flex-1 truncate text-sm">
            {item.label}
          </span>
          {item.detail && (
            <span className="text-fg-subtle relative font-mono text-xs tabular-nums">
              {item.detail}
            </span>
          )}
          <span className="relative w-14 text-right font-mono text-sm tabular-nums">
            {formatCount(item.value)}
          </span>
        </li>
      ))}
    </ul>
  );
}
