// How a person reads clock times in every Soroi app. Account stores it in auth.users.time_format.
export const timeFormats = [
  { id: "24h", name: "24-hour", example: "14:30" },
  { id: "12h", name: "12-hour", example: "2:30 PM" },
] as const;

export type TimeFormat = (typeof timeFormats)[number]["id"];

// Null and unknown values mean 24-hour, the default.
export function timeFormatOf(value: unknown): TimeFormat {
  return value === "12h" ? "12h" : "24h";
}
