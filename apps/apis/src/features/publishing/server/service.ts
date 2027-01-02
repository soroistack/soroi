import type { ProjectRow } from "~/features/projects/server/service";
import type { PublicChoices } from "~/features/publishing/public-doc";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, ne } from "drizzle-orm";
import { partKeys } from "~/features/api-doc/api-doc";
import { endpointKey, flowKey } from "~/features/api-doc/keys";
import { outlineOf, withSlugs } from "~/features/api-doc/outline";
import { memberRole } from "~/features/members/server/members";
import { project } from "~/features/projects/server/schema";
import {
  findProject,
  lockProject,
  requireManager,
} from "~/features/projects/server/service";
import { keptPrivate, publicApi } from "~/features/publishing/public-doc";

const choicesOf = (row: ProjectRow): PublicChoices => ({
  leftOut: row.leftOut,
  publicServers: row.publicServers,
});

/** What the owner sees on the "Public page" screen. */
export async function publishingState(db: DbOrTx, actor: Actor, id: string) {
  const row = await findProject(db, actor, id);
  const leftOut = new Set(row.leftOut);
  const fresh = new Set(row.newKeys);
  const open = publicApi(row.doc, choicesOf(row));
  const openFlows = new Set(open.flows.map((flow) => flow.id));
  const groups = new Map<
    string,
    { key: string; method: string; path: string; name?: string }[]
  >();
  for (const group of outlineOf(row.doc).groups)
    groups.set(group.name, group.endpoints);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    version: row.version,
    published: row.published,
    canManage: actor.isAdmin || row.createdBy === actor.userId,
    groups: [...groups].map(([name, endpoints]) => ({
      name,
      endpoints: endpoints.map(({ key, method, path, name: label }) => ({
        key,
        method,
        path,
        name: label,
        shown: !leftOut.has(key),
        fresh: fresh.has(key),
      })),
    })),
    flows: (row.doc.flows ?? []).map((flow) => {
      const key = flowKey(flow);
      const missing = (flow.steps ?? []).find(
        (step) =>
          leftOut.has(step.call) ||
          !row.doc.endpoints?.some((item) => endpointKey(item) === step.call),
      );
      return {
        key,
        name: flow.name,
        chosen: !leftOut.has(key),
        shown: openFlows.has(flow.id),
        fresh: fresh.has(key),
        blockedBy: missing?.call ?? null,
      };
    }),
    servers: (row.doc.servers ?? []).map((server) => ({
      name: server.name ?? null,
      url: server.url,
      shown: row.publicServers.includes(server.url),
    })),
    kept: keptPrivate(row.doc, choicesOf(row)),
    open,
  };
}

export type PublishingState = Awaited<ReturnType<typeof publishingState>>;

async function change(
  db: Db,
  actor: Actor,
  id: string,
  values: (row: ProjectRow) => Partial<ProjectRow>,
) {
  await db.transaction(async (tx) => {
    const row = await lockProject(tx, actor, id);
    requireManager(actor, row);
    await tx.update(project).set(values(row)).where(eq(project.id, id));
  });
}

/** Adds endpoints and flows to the public page, or takes them off it. */
export function choose(
  db: Db,
  actor: Actor,
  input: { id: string; keys: string[]; shown: boolean },
) {
  return change(db, actor, input.id, (row) => {
    const known = new Set(partKeys(row.doc));
    const chosen = new Set(input.keys.filter((key) => known.has(key)));
    const others = row.leftOut.filter((key) => !chosen.has(key));
    return {
      leftOut: input.shown ? others : [...others, ...chosen],
      newKeys: row.newKeys.filter((key) => !chosen.has(key)),
    };
  });
}

export function chooseServer(
  db: Db,
  actor: Actor,
  input: { id: string; url: string; shown: boolean },
) {
  return change(db, actor, input.id, (row) => {
    const others = row.publicServers.filter((url) => url !== input.url);
    const known = row.doc.servers?.some((server) => server.url === input.url);
    return {
      publicServers: input.shown && known ? [...others, input.url] : others,
    };
  });
}

export async function setAddress(
  db: Db,
  actor: Actor,
  input: { id: string; slug: string },
) {
  const [taken] = await db
    .select({ id: project.id })
    .from(project)
    .where(and(eq(project.slug, input.slug), ne(project.id, input.id)));
  if (taken)
    throw new TRPCError({
      code: "CONFLICT",
      message: "Another page has this address.",
    });
  await change(db, actor, input.id, () => ({ slug: input.slug }));
}

/** `version` is the description the owner looked at. A newer one needs a second look. */
export function publish(
  db: Db,
  actor: Actor,
  input: { id: string; version: number },
) {
  return change(db, actor, input.id, (row) => {
    if (row.version !== input.version)
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "The API changed while you were here. Look at the list again, then publish.",
      });
    return {
      published: true,
      firstPublishedAt: row.firstPublishedAt ?? new Date(),
    };
  });
}

export function unpublish(db: Db, actor: Actor, id: string) {
  return change(db, actor, id, () => ({ published: false }));
}

const noPage = () =>
  new TRPCError({ code: "NOT_FOUND", message: "There is no such page." });

// Before publishing, only members of the workspace see the page, as a preview.
async function visiblePage(
  db: DbOrTx,
  slug: string,
  viewer: () => Promise<string | null>,
) {
  const [row] = await db.select().from(project).where(eq(project.slug, slug));
  if (!row) throw noPage();
  if (!row.published) {
    const viewerId = await viewer();
    if (!viewerId || !(await memberRole(db, row.workspaceId, viewerId)))
      throw noPage();
  }
  return { row, api: publicApi(row.doc, choicesOf(row)) };
}

type Viewer = () => Promise<string | null>;

export async function publicSite(db: DbOrTx, slug: string, viewer: Viewer) {
  const { row, api } = await visiblePage(db, slug, viewer);
  return {
    slug: row.slug,
    preview: !row.published,
    updatedAt: row.updatedAt,
    outline: outlineOf(api),
  };
}

export async function publicEndpointPage(
  db: DbOrTx,
  slug: string,
  endpointSlug: string,
  viewer: Viewer,
) {
  const { api } = await visiblePage(db, slug, viewer);
  const found = withSlugs(api.endpoints).find(
    (item) => item.slug === endpointSlug,
  );
  if (!found) throw noPage();
  return found.endpoint;
}

export async function publicFlowPage(
  db: DbOrTx,
  slug: string,
  flowId: string,
  viewer: Viewer,
) {
  const { api } = await visiblePage(db, slug, viewer);
  const flow = api.flows.find((item) => item.id === flowId);
  if (!flow) throw noPage();
  const calls = new Set(flow.steps.map((step) => step.call));
  return {
    flow,
    endpoints: withSlugs(api.endpoints).filter(({ endpoint }) =>
      calls.has(endpointKey(endpoint)),
    ),
  };
}
