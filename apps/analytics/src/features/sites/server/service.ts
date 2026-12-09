import type { SiteInput } from "~/features/sites/sites";
import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
import { site } from "~/features/sites/server/schema";
import { db } from "~/platform/db";

const columns = {
  id: site.id,
  name: site.name,
  domain: site.domain,
  tag: site.tag,
  createdAt: site.createdAt,
};

export type Site = Awaited<ReturnType<typeof listSites>>[number];

export function listSites(ownerId: string) {
  return db
    .select(columns)
    .from(site)
    .where(eq(site.ownerId, ownerId))
    .orderBy(asc(site.name));
}

export async function getOwnedSite(ownerId: string, siteId: string) {
  const [row] = await db
    .select(columns)
    .from(site)
    .where(and(eq(site.id, siteId), eq(site.ownerId, ownerId)));
  return row ?? null;
}

// For the public ingest endpoint, which knows only the site id from the snippet.
export async function getSiteDomain(siteId: string) {
  const [row] = await db
    .select({ id: site.id, domain: site.domain, ownerId: site.ownerId })
    .from(site)
    .where(eq(site.id, siteId));
  return row ?? null;
}

// The site of a Soroi project key: the linked one, else the workspace's site for this host
// (linked from now on), else a new site for the host.
export async function siteForKey(
  key: { id: string; workspaceId: string; name: string },
  host: string,
) {
  const domainColumns = { id: site.id, domain: site.domain };
  const [linked] = await db
    .select(domainColumns)
    .from(site)
    .where(eq(site.soroiKeyId, key.id));
  if (linked) return linked;
  const [adopted] = await db
    .update(site)
    .set({ soroiKeyId: key.id })
    .where(
      and(
        eq(site.ownerId, key.workspaceId),
        eq(site.domain, host),
        isNull(site.soroiKeyId),
      ),
    )
    .returning(domainColumns);
  if (adopted) return adopted;
  const [created] = await db
    .insert(site)
    .values({
      ownerId: key.workspaceId,
      name: key.name,
      domain: host,
      soroiKeyId: key.id,
    })
    .onConflictDoNothing()
    .returning(domainColumns);
  return created ?? null;
}

async function domainTaken(ownerId: string, domain: string, exceptId = "") {
  const [row] = await db
    .select({ id: site.id })
    .from(site)
    .where(and(eq(site.ownerId, ownerId), eq(site.domain, domain)));
  return Boolean(row && row.id !== exceptId);
}

export async function createSite(ownerId: string, input: SiteInput) {
  if (await domainTaken(ownerId, input.domain)) {
    return { ok: false as const, message: "You already track this domain" };
  }
  const [row] = await db
    .insert(site)
    .values({ ownerId, ...input })
    .returning(columns);
  if (!row) throw new Error("Insert returned no site");
  return { ok: true as const, site: row };
}

export async function updateSite(
  ownerId: string,
  siteId: string,
  input: SiteInput,
) {
  if (await domainTaken(ownerId, input.domain, siteId)) {
    return { ok: false as const, message: "You already track this domain" };
  }
  const [row] = await db
    .update(site)
    .set(input)
    .where(and(eq(site.id, siteId), eq(site.ownerId, ownerId)))
    .returning(columns);
  return row
    ? { ok: true as const, site: row }
    : { ok: false as const, message: "Not found" };
}

export async function deleteSite(ownerId: string, siteId: string) {
  const rows = await db
    .delete(site)
    .where(and(eq(site.id, siteId), eq(site.ownerId, ownerId)))
    .returning({ id: site.id });
  return rows.length > 0;
}

export async function siteCounts(workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ ownerId: site.ownerId, sites: count() })
    .from(site)
    .where(inArray(site.ownerId, workspaceIds))
    .groupBy(site.ownerId);
  return new Map(rows.map((row) => [row.ownerId, row.sites]));
}
