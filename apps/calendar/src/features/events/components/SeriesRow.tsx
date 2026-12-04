import type { CSSProperties } from "react";

// One repeating event in the list of the Repeating page.
export function SeriesRow({
  title,
  rule,
  next,
  calendarName,
  hue,
  onOpen,
}: {
  title: string;
  rule: string;
  next: string | null;
  calendarName: string;
  hue: CSSProperties;
  onOpen: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="hover:bg-raised/70 rounded-control flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left"
      >
        <span style={hue} className="cal-dot size-2.5 shrink-0 rounded-full" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{title}</span>
          <span className="text-fg-subtle text-caption truncate">
            {rule} · {calendarName}
          </span>
        </span>
        <span className="text-fg-muted shrink-0 text-sm tabular-nums">
          {next ?? "Ended"}
        </span>
      </button>
    </li>
  );
}
