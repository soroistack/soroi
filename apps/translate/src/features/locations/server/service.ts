import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, inArray, like, ne, sql } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import {
  MAX_PLACES_PER_KEY,
  normalizePlaceUrl,
} from "~/features/locations/locations";
import { keyLocation } from "~/features/locations/server/schema";
import { translationKey } from "~/features/translations/server/schema";

export async function listLocations(db: DbOrTx, keyId: string) {
  return db
    .select({
      id: keyLocation.id,
      url: keyLocation.url,
      title: keyLocation.title,
      steps: keyLocation.steps,
      seenAt: keyLocation.seenAt,
      seenBy: user.name,
      createdAt: keyLocation.createdAt,
    })
    .from(keyLocation)
    .leftJoin(user, eq(user.id, keyLocation.seenById))
    .where(eq(keyLocation.keyId, keyId))
    .orderBy(
      desc(sql`${keyLocation.steps} <> ''`),
      desc(sql`coalesce(${keyLocation.seenAt}, ${keyLocation.createdAt})`),
    );
}

// Keeps the newest places per key. Places with steps stay, because a person wrote them.
async function prune(db: DbOrTx, keyIds: string[]) {
  if (keyIds.length === 0) return;
  await db.execute(sql`
    delete from ${keyLocation} where id in (
      select id from (
        select id, steps, row_number() over (
          partition by key_id order by coalesce(seen_at, created_at) desc
        ) as place
        from ${keyLocation}
        where key_id in (${sql.join(
          keyIds.map((id) => sql`${id}`),
          sql`, `,
        )})
      ) ranked
      where ranked.place > ${MAX_PLACES_PER_KEY} and ranked.steps = ''
    )`);
}

// Called by the in-page editor for the keys it found on one page.
// The page must be on the grant's origin, so a grant cannot add links to other sites.
export async function recordSeen(
  db: DbOrTx,
  input: {
    projectId: string;
    origin: string;
    url: string;
    title: string;
    keys: string[];
    userId: string;
  },
) {
  const url = normalizePlaceUrl(input.url);
  if (!url || new URL(url).origin !== input.origin) return { recorded: 0 };
  if (input.keys.length === 0) return { recorded: 0 };
  const found = await db
    .select({ id: translationKey.id })
    .from(translationKey)
    .where(
      and(
        eq(translationKey.projectId, input.projectId),
        inArray(translationKey.key, input.keys),
      ),
    );
  if (found.length === 0) return { recorded: 0 };
  const now = new Date();
  await db
    .insert(keyLocation)
    .values(
      found.map((row) => ({
        projectId: input.projectId,
        keyId: row.id,
        url,
        title: input.title.slice(0, 200),
        seenAt: now,
        seenById: input.userId,
      })),
    )
    .onConflictDoUpdate({
      target: [keyLocation.keyId, keyLocation.url],
      set: {
        title: sql`excluded.title`,
        seenAt: now,
        seenById: input.userId,
      },
    });
  await prune(
    db,
    found.map((row) => row.id),
  );
  return { recorded: found.length };
}

export type AddLocationResult =
  | { ok: true }
  | { ok: false; reason: "url" | "unknown_key" };

// A place added by hand, or new steps for a place that exists.
export async function addLocation(
  db: DbOrTx,
  input: { projectId: string; key: string; url: string; steps: string },
): Promise<AddLocationResult> {
  const url = normalizePlaceUrl(input.url);
  if (!url) return { ok: false, reason: "url" };
  const [found] = await db
    .select({ id: translationKey.id })
    .from(translationKey)
    .where(
      and(
        eq(translationKey.projectId, input.projectId),
        eq(translationKey.key, input.key),
      ),
    );
  if (!found) return { ok: false, reason: "unknown_key" };
  await db
    .insert(keyLocation)
    .values({
      projectId: input.projectId,
      keyId: found.id,
      url,
      steps: input.steps,
    })
    .onConflictDoUpdate({
      target: [keyLocation.keyId, keyLocation.url],
      set: { steps: input.steps },
    });
  return { ok: true };
}

export async function updateLocationSteps(
  db: DbOrTx,
  input: { projectId: string; id: string; steps: string },
) {
  const updated = await db
    .update(keyLocation)
    .set({ steps: input.steps })
    .where(
      and(
        eq(keyLocation.id, input.id),
        eq(keyLocation.projectId, input.projectId),
      ),
    )
    .returning({ id: keyLocation.id });
  return updated.length > 0;
}

export async function deleteLocation(
  db: DbOrTx,
  input: { projectId: string; id: string },
) {
  const deleted = await db
    .delete(keyLocation)
    .where(
      and(
        eq(keyLocation.id, input.id),
        eq(keyLocation.projectId, input.projectId),
      ),
    )
    .returning({ id: keyLocation.id });
  return deleted.length > 0;
}

// Steps for the in-page editor, so it can tell a person how to reach a text that is not on the page.
export async function guidesForOrigin(
  db: DbOrTx,
  projectId: string,
  origin: string,
) {
  const rows = await db
    .select({
      key: translationKey.key,
      url: keyLocation.url,
      title: keyLocation.title,
      steps: keyLocation.steps,
    })
    .from(keyLocation)
    .innerJoin(translationKey, eq(translationKey.id, keyLocation.keyId))
    .where(
      and(
        eq(keyLocation.projectId, projectId),
        ne(keyLocation.steps, ""),
        like(keyLocation.url, `${origin}/%`),
      ),
    );
  const guides: Record<
    string,
    { url: string; title: string; steps: string }[]
  > = {};
  for (const row of rows) {
    if (!row.url.startsWith(`${origin}/`)) continue;
    (guides[row.key] ??= []).push({
      url: row.url,
      title: row.title,
      steps: row.steps,
    });
  }
  return guides;
}
