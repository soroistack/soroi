import type { VisibleCalendarRow } from "~/features/calendars/components/calendar-types";
import { Button, Modal } from "@soroi/ui";
import { Plus } from "lucide-react";
import { accessLabels } from "~/features/calendars/access";
import { hueStyle } from "~/features/calendars/calendar-colors";

// The calendars others shared with the person, or with the whole workspace, that are not in their list.
export function AddCalendarDialog({
  available,
  onAdd,
  onClose,
}: {
  available: VisibleCalendarRow[];
  onAdd: (calendarId: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal title="Add a calendar" onClose={onClose}>
      {available.length === 0 ? (
        <p className="text-fg-muted text-sm">
          No other calendars to add. When someone shares a calendar with you or
          with the whole workspace, it shows here.
        </p>
      ) : (
        <ul className="border-line divide-line rounded-control flex flex-col divide-y border">
          {available.map((calendar) => (
            <li
              key={calendar.id}
              className="flex items-center gap-3 px-3 py-2.5"
            >
              <span
                style={hueStyle(calendar.color)}
                className="cal-dot size-3 shrink-0 rounded-full"
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">
                  {calendar.name}
                </span>
                <span className="text-fg-subtle text-2xs truncate">
                  {calendar.ownerName} ·{" "}
                  {
                    accessLabels[
                      calendar.role === "owner" ? "edit" : calendar.role
                    ]
                  }
                </span>
              </span>
              <Button size="sm" onClick={() => onAdd(calendar.id)}>
                <Plus />
                Add
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
