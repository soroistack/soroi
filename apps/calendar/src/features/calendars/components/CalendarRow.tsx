import type { CSSProperties, ReactNode } from "react";

// One line of the calendar list: a coloured box that shows or hides the calendar, and an action.
export function CalendarRow({
  name,
  detail,
  hue,
  active,
  onToggle,
  action,
}: {
  name: string;
  detail?: string;
  hue: CSSProperties;
  active: boolean;
  onToggle: (active: boolean) => void;
  action?: ReactNode;
}) {
  return (
    <li className="group hover:bg-raised/70 rounded-control flex items-center gap-1 pr-1">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-1.5 pl-2">
        <input
          type="checkbox"
          checked={active}
          onChange={(event) => onToggle(event.target.checked)}
          style={hue}
          className="cal-check size-4 shrink-0 cursor-pointer"
        />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm">{name}</span>
          {detail ? (
            <span className="text-fg-subtle text-2xs truncate">{detail}</span>
          ) : null}
        </span>
      </label>
      {action}
    </li>
  );
}
