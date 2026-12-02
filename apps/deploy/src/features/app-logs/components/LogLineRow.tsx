import type { ViewRow } from "~/features/app-logs/components/log-view";
import { formatTime } from "~/features/app-logs/components/log-view";
import { cn } from "~/ui/class-names";

type LineRow = Extract<ViewRow, { kind: "line" }>;

const STREAM_LABELS = {
  stdout: "out",
  stderr: "err",
  dokkr: "deploy",
} as const;

const LEVEL_BARS = {
  error: "border-danger",
  warn: "border-flare",
  info: "border-transparent",
  debug: "border-transparent",
} as const;

export function LogLineRow({ row }: { row: LineRow }) {
  const { line } = row;
  return (
    <li
      className={cn(
        "hover:bg-raised/40 grid grid-cols-[4.5rem_2.75rem_minmax(0,1fr)] gap-2 border-l-2 pr-3 pl-2.5",
        line.level ? LEVEL_BARS[line.level] : "border-transparent",
      )}
    >
      <time
        dateTime={line.at}
        title={line.at}
        className="text-fg-subtle tabular-nums select-none"
      >
        {formatTime(line.at)}
      </time>
      <span
        className={cn(
          "select-none",
          line.stream === "stderr"
            ? "text-flare/80"
            : line.stream === "dokkr"
              ? "text-plasma/80"
              : "text-fg-subtle",
        )}
      >
        {STREAM_LABELS[line.stream]}
      </span>
      <span
        className={cn(
          "break-words whitespace-pre-wrap",
          line.level === "error" || row.tone === "danger"
            ? "text-danger"
            : line.level === "warn" || row.tone === "flare"
              ? "text-flare"
              : line.stream === "dokkr"
                ? "text-fg-muted"
                : "text-fg",
        )}
      >
        {row.text || " "}
        {row.fields ? (
          <span className="text-fg-subtle"> {row.fields}</span>
        ) : null}
      </span>
    </li>
  );
}
