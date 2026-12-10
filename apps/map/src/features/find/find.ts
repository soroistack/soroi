// Soroi Find answers, shared by the server and the pages. The phone app copies them in
// `apps/find-mobile/src/features/api/types.ts`.

export type Contact = { id: string; name: string; email: string };

export type Person = Contact & {
  paused: boolean;
  /** [lng, lat], or null before the first fix or while sharing is paused. */
  position: [number, number] | null;
  accuracy: number | null;
  /** Epoch ms. */
  fixedAt: number | null;
  since: number | null;
  checkedAt: number | null;
  battery: number | null;
  /** A push asked the phone for a fresh fix and the answer has not come yet. */
  asking: boolean;
};

export type Shares = {
  paused: boolean;
  sharingWith: Contact[];
  seeing: Contact[];
};

export type Fix = { lng: number; lat: number; accuracy: number; time: number };

export type FixSource = "move" | "ping" | "open";

/** A fix counts as fresh this long. A viewer who opens the map later makes the server ask the phone. */
export const FRESH_MS = 2 * 60_000;
/** At most one push per sharing phone in this time, however many people look. */
export const PING_GAP_MS = 2 * 60_000;
