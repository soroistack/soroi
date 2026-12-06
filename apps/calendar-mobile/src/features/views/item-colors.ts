import type { HueColors } from "~/features/calendars/colors";
import type { DayItem } from "~/features/views/items";
import {
  HOLIDAY_HUE,
  hueColors,
  hueOf,
  NOTES_HUE,
} from "~/features/calendars/colors";

export function itemColors(item: DayItem, dark: boolean): HueColors {
  if (item.type === "holiday") return hueColors(HOLIDAY_HUE, dark);
  if (item.type === "task") return hueColors(NOTES_HUE, dark);
  return hueColors(hueOf(item.calendar.color), dark);
}

/** Up to three different dot colours for a day of the month grid. */
export function dayDots(items: DayItem[], dark: boolean) {
  const dots: string[] = [];
  for (const item of items) {
    const { dot } = itemColors(item, dark);
    if (!dots.includes(dot)) dots.push(dot);
    if (dots.length === 3) break;
  }
  return dots;
}
