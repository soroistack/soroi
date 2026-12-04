import type { CSSProperties } from "react";
import type { DayKey } from "~/features/views/days";

export type Holiday = { date: DayKey; name: string; localName: string };
export type HolidayCountry = { code: string; name: string };

// Red, as on printed calendars.
export const HOLIDAY_HUE: CSSProperties = { "--hue": 25 } as CSSProperties;
