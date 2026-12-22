import type { CSSProperties } from "react";
import type { NotesTask } from "~/features/tasks/plan";
import { cn } from "@soroi/ui";
import { Circle, CircleCheck, FileText } from "lucide-react";
import { NOTES_HUE } from "~/features/calendars/calendar-colors";
import { useHour12 } from "~/features/session/use-hour12";
import { euDate, wallTime } from "~/features/views/format";

// A Soroi Notes page on its day. A click opens its date and task state.
export function TaskChip({
  task,
  showTime = false,
  className,
  style,
  onOpen,
}: {
  task: NotesTask;
  showTime?: boolean;
  className?: string;
  style?: CSSProperties;
  onOpen: (task: NotesTask) => void;
}) {
  const hour12 = useHour12();
  const Icon = task.done === null ? FileText : task.done ? CircleCheck : Circle;
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onOpen(task);
      }}
      title={
        task.lateSince
          ? `${task.title} · due ${euDate(task.lateSince)} · Soroi Notes`
          : task.undated
            ? `${task.title} · no date · Soroi Notes`
            : `${task.title} · Soroi Notes`
      }
      style={{ ...NOTES_HUE, ...style }}
      className={cn(
        "cal-event rounded-chip text-2xs flex min-w-0 cursor-pointer items-center gap-1 px-1.5 py-0.5 text-left font-medium hover:brightness-95",
        className,
      )}
    >
      <Icon
        className={cn("size-3 shrink-0", task.lateSince && "text-danger")}
      />
      {showTime && task.when.time ? (
        <span className="shrink-0 tabular-nums opacity-75">
          {wallTime(task.when.time, hour12)}
        </span>
      ) : null}
      <span className={cn("truncate", task.done && "line-through opacity-70")}>
        {task.title}
      </span>
    </button>
  );
}
