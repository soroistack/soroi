// Locked copies: one encrypted pg_dump per database per night in an Object Lock (COMPLIANCE) bucket.
// The bucket's default retention keeps every copy for this long. Nobody can delete one earlier.
export const OFFSITE_RETENTION_DAYS = 30;

// Copies start after this hour (UTC): 03:00 in Tallinn in winter, when the apps are quiet.
export const NIGHTLY_HOUR_UTC = 1;

// A presigned upload works this long. A night's dumps finish well within it.
export const UPLOAD_URL_TTL_SECONDS = 6 * 60 * 60;

// A queued copy without a result after this long counts as failed.
export const STALE_COPY_MS = 8 * 60 * 60 * 1000;

export const OFFSITE_COPY_STATUSES = ["queued", "uploaded", "failed"] as const;
export type OffsiteCopyStatus = (typeof OFFSITE_COPY_STATUSES)[number];

// The name Dokkr's own database has in the copy list.
export const DOKKR_DATABASE_NAME = "dokkr";

function stamp(now: Date) {
  return now.toISOString().slice(0, 16).replace(":", "");
}

// e.g. postgres/<appServerId>/shop/2026-11-10T0100.dump.gpg
export function appCopyKey(appServerId: string, database: string, now: Date) {
  return `postgres/${appServerId}/${database}/${stamp(now)}.dump.gpg`;
}

export function dokkrCopyKey(now: Date) {
  return `dokkr/${stamp(now)}.dump.gpg`;
}

// The start of the current night's window. A copy made after it counts for tonight.
export function nightStart(now: Date) {
  const start = new Date(now);
  start.setUTCHours(NIGHTLY_HOUR_UTC, 0, 0, 0);
  if (start > now) start.setUTCDate(start.getUTCDate() - 1);
  return start;
}
