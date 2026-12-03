import type { CSSProperties } from "react";
import type { NotesTask } from "~/features/tasks/plan";
import { appUrl } from "@soroi/suite/urls";
import { cn } from "@soroi/ui";
import { Circle, CircleCheck, FileText } from "lucide-react";
import { NOTES_HUE } from "~/features/calendars/calendar-colors";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// A Soroi Notes page on its day. It opens the page in Notes, where its date and task state change.
export function TaskChip({
  task,
  showTime = false,
  className,
  style,
}: {
  task: NotesTask;
  showTime?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const Icon = task.done === null ? FileText : task.done ? CircleCheck : Circle;
  return (
    <a
      href={appUrl("notes", SOROI_DOMAIN, `/p/${task.pageId}`)}
      onClick={(event) => event.stopPropagation()}
      title={`${task.title} · open in Soroi Notes`}
      style={{ ...NOTES_HUE, ...style }}
      className={cn(
        "cal-event rounded-chip text-2xs flex min-w-0 items-center gap-1 px-1.5 py-0.5 font-medium hover:brightness-95",
        className,
      )}
    >
      <Icon className="size-3 shrink-0" />
      {showTime && task.when.time ? (
        <span className="shrink-0 tabular-nums opacity-75">
          {task.when.time}
        </span>
      ) : null}
      <span className={cn("truncate", task.done && "line-through opacity-70")}>
        {task.title}
      </span>
    </a>
  );
}
