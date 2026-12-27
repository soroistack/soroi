import type { LogLine, LogStream } from "~/features/apps/components/deploy-log";
import { cn } from "~/ui/class-names";

const STREAM_COLORS: Record<LogStream, string> = {
  build: "text-fg-subtle",
  release: "text-plasma/80",
  deploy: "text-ion/80",
  runtime: "text-flare/80",
};

const TONE_CLASSES = {
  danger: "text-danger",
  flare: "text-flare",
} as const;

export function DeployLogLine({ line }: { line: Omit<LogLine, "id"> }) {
  return (
    <li className="hover:bg-raised/40 grid grid-cols-[4.25rem_minmax(0,1fr)] gap-2 px-3">
      <span className={cn("select-none", STREAM_COLORS[line.stream])}>
        {line.stream}
      </span>
      <span
        className={cn(
          "break-words whitespace-pre-wrap",
          line.tone ? TONE_CLASSES[line.tone] : "text-fg",
        )}
      >
        {line.text || " "}
      </span>
    </li>
  );
}
