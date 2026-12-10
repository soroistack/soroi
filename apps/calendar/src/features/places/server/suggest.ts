import type { DbOrTx } from "~/platform/db";
import { appRuns, appUrl } from "@soroi/suite";
import { sql } from "drizzle-orm";
import { env } from "~/platform/env";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export type MeetingSuggestion = {
  title: string;
  link: string;
  startsAt: Date | null;
};

export type PlaceSuggestion = { id: string; name: string; address: string };

const local = env.APP_ENV !== "production";
const MAP_TIMEOUT_MS = 2500;
// Postgres codes for a missing schema, table, column or right: Meet is not migrated or has not granted yet.
const NOT_READY = new Set(["42P01", "42703", "3F000", "42501"]);

/**
 * Soroi Meet meetings of every workspace of the person: planned ones that have not ended, first,
 * then instant ones used in the last 30 days.
 * Meet owns the table and grants Calendar these columns in its release.
 */
export async function suggestMeetings(
  db: DbOrTx,
  userId: string,
  query: string,
): Promise<MeetingSuggestion[]> {
  if (!appRuns("meet", local)) return [];
  const words = `%${query.trim().replace(/[\\%_]/g, "\\$&")}%`;
  try {
    const result = await db.execute<{
      code: string;
      title: string;
      starts_at: string | null;
    }>(sql`
      select code, title, starts_at
      from meet.meeting
      where workspace_id in (select workspace_id from auth.members where user_id = ${userId})
        and (ends_at > now()
          or (starts_at is null and coalesce(last_joined_at, created_at) > now() - interval '30 days'))
        and (title ilike ${words} or code ilike ${words})
      order by starts_at is null, starts_at, coalesce(last_joined_at, created_at) desc
      limit 5
    `);
    return result.rows.map((row) => ({
      title: row.title || "Meeting",
      link: appUrl("meet", SOROI_DOMAIN, `/${row.code}`),
      startsAt: row.starts_at ? new Date(row.starts_at) : null,
    }));
  } catch (error) {
    const failed = error as { code?: string; cause?: { code?: string } };
    const code = failed.code ?? failed.cause?.code;
    if (code && NOT_READY.has(code)) return [];
    throw error;
  }
}

// Places from Soroi Map's public search. When Map does not answer in time, there are none.
export async function suggestPlaces(query: string): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2 || !appRuns("map", local)) return [];
  try {
    const response = await fetch(
      appUrl("map", SOROI_DOMAIN, `/api/search?q=${encodeURIComponent(q)}`),
      { signal: AbortSignal.timeout(MAP_TIMEOUT_MS) },
    );
    if (!response.ok) return [];
    const body = (await response.json()) as {
      places?: { id: string; name: string; address: string; area: string }[];
    };
    return (body.places ?? []).slice(0, 5).map((place) => ({
      id: place.id,
      name: place.name,
      address: [place.address, place.area].filter(Boolean).join(", "),
    }));
  } catch {
    return [];
  }
}
