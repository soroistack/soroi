import type { EntryRow } from "~/features/entries/server/service";
import { cn } from "@soroi/ui";
import { Lock, Play } from "lucide-react";
import { entryLength, formatHours } from "~/features/clock/duration";
import { localTime } from "~/features/clock/zone";
import { ProjectLabel } from "~/features/projects/components/ProjectLabel";

export function EntryListRow({
  entry,
  now,
  timeZone,
  onOpen,
  onContinue,
}: {
  entry: EntryRow;
  now: number;
  timeZone: string;
  onOpen: () => void;
  onContinue?: () => void;
}) {
  const running = entry.endedAt === null;
  return (
    <li className="group hover:bg-raised/50 flex items-center gap-2 px-3 py-2.5 transition-colors sm:gap-4 sm:px-4">
      <button
        type="button"
        onClick={onOpen}
        className="grid min-w-0 flex-1 cursor-pointer grid-cols-1 items-center gap-x-4 gap-y-0.5 text-left sm:grid-cols-[1fr_14rem_8rem_3.5rem]"
      >
        <span
          className={cn(
            "truncate text-sm",
            entry.description ? "text-fg" : "text-fg-subtle",
          )}
        >
          {entry.description || "No description"}
        </span>
        <ProjectLabel projectId={entry.projectId} />
        <span className="text-fg-muted flex items-center gap-1.5 font-mono text-xs tabular-nums">
          {entry.locked ? (
            <Lock aria-label="Locked" className="text-fg-subtle size-3" />
          ) : null}
          {localTime(entry.startedAt, timeZone)} to{" "}
          {entry.endedAt ? localTime(entry.endedAt, timeZone) : "now"}
        </span>
        <span
          suppressHydrationWarning
          className={cn(
            "font-mono text-sm tabular-nums sm:text-right",
            running ? "text-accent" : "text-fg",
          )}
        >
          {formatHours(entryLength(entry, now))}
        </span>
      </button>
      {onContinue && !running ? (
        <button
          type="button"
          onClick={onContinue}
          aria-label="Start this again"
          title="Start this again"
          className="text-fg-subtle hover:text-accent rounded-chip hover:bg-raised grid size-8 shrink-0 cursor-pointer place-items-center opacity-60 transition group-hover:opacity-100"
        >
          <Play className="size-3.5 fill-current" />
        </button>
      ) : (
        <span className="size-8 shrink-0" />
      )}
    </li>
  );
}
