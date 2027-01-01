export const PLACES = ["inbox", "archive", "spam", "trash"] as const;

export type Place = (typeof PLACES)[number];

export const HIDDEN_PLACES: Place[] = ["spam", "trash"];
