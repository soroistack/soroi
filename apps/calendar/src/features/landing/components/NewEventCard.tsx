import type { ShownEvent } from "~/features/views/layout";
import { buttonVariants, cn, inputClasses } from "@soroi/ui";
import { localTime } from "~/features/events/event-form";
import { weekend, ZONE } from "~/features/landing/demo-week";
import { keyIn } from "~/features/views/days";
import { dayLabel, euDate } from "~/features/views/format";

// The "New event" dialog of the app, with only the fields the demo fills in.
export function NewEventCard({
  event,
  title,
  saving,
}: {
  event: ShownEvent;
  title: string;
  saving: boolean;
}) {
  const day = keyIn(event.start, ZONE);
  const field = cn(inputClasses, "flex h-9 items-center text-sm tabular-nums");
  return (
    <div
      inert
      className="demo-dialog rounded-panel bg-surface shadow-menu animate-pop-in flex flex-col gap-3 p-4"
    >
      <span className="font-display text-base font-medium tracking-tight">
        New event
      </span>
      <span
        className={cn(
          inputClasses,
          "flex h-10 items-center text-base font-medium",
        )}
      >
        {title}
        <span className="trail-caret" />
      </span>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Starts{" "}
          <span className="text-fg-subtle font-normal">
            {dayLabel(day, "EEEE")}
          </span>
        </span>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <span className={field}>{euDate(day)}</span>
          <span className={cn(field, "w-20")}>
            {localTime(event.start, ZONE)}
          </span>
        </div>
      </div>
      <div className="flex items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-sm font-medium">Calendar</span>
          <span className={cn(field, "truncate")}>{weekend.name}</span>
        </div>
        <span
          className={cn(
            buttonVariants({ variant: "primary" }),
            "transition-opacity",
            saving && "opacity-70",
          )}
        >
          Save
        </span>
      </div>
    </div>
  );
}
