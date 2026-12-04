import type { Holiday } from "~/features/holidays/holiday";
import { HOLIDAY_HUE } from "~/features/holidays/holiday";

// A public holiday on its day. It cannot be opened or changed.
export function HolidayChip({ holiday }: { holiday: Holiday }) {
  return (
    <span
      title={holiday.localName}
      style={HOLIDAY_HUE}
      className="cal-event rounded-chip text-2xs flex min-w-0 items-center px-1.5 py-0.5 font-medium"
    >
      <span className="truncate">{holiday.name}</span>
    </span>
  );
}
