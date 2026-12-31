import type { ApiDoc, ApiPatch } from "~/features/api-doc/api-doc";
import type { ChangeSource } from "~/features/projects/server/schema";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, like, sql } from "drizzle-orm";
import {
  apiDocSchema,
  apiPatchSchema,
  partKeys,
} from "~/features/api-doc/api-doc";
import { applyPatch, withoutRepeats } from "~/features/api-doc/merge";
import { outlineOf, withSlugs } from "~/features/api-doc/outline";
import { findSecrets } from "~/features/api-doc/secret-check";
import { authUser } from "~/features/members/server/auth-tables";
import { project } from "~/features/projects/server/schema";
import { suggestAddress } from "~/features/publishing/address";

export type ProjectRow = typeof project.$inferSelect;

const MAX_ISSUES = 12;

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "No such API project." });

function parseWith<T>(
  schema: {
    safeParse: (value: unknown) =>
      | { success: true; data: T }
      | {
          success: false;
          error: { issues: { path: PropertyKey[]; message: string }[] };
        };
  },
  value: unknown,
): T {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const { issues } = parsed.error;
  const lines = issues
    .slice(0, MAX_ISSUES)
    .map((issue) => `${issue.path.map(String).join(".")}: ${issue.message}`);
  if (issues.length > MAX_ISSUES)
    lines.push(`and ${issues.length - MAX_ISSUES} more`);
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: `The description has mistakes. ${lines.join("; ")}`,
  });
}

function refuseSecrets(doc: ApiDoc) {
  const places = findSecrets(doc);
  if (places.length === 0) return;
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: `This looks like a real token or key, so nothing was saved: ${places.slice(0, MAX_ISSUES).join(", ")}. Write a name like {{token}} in its place.`,
  });
}

export function parseDoc(input: unknown): ApiDoc {
  const doc = withoutRepeats(parseWith(apiDocSchema, input));
  refuseSecrets(doc);
  return doc;
}

export function parsePatch(input: unknown): ApiPatch {
  return parseWith(apiPatchSchema, input);
}

export function canManage(actor: Actor, row: Pick<ProjectRow, "createdBy">) {
  return actor.isAdmin || row.createdBy === actor.userId;
}

export async function findProject(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .select()
    .from(project)
    .where(and(eq(project.id, id), eq(project.workspaceId, actor.workspaceId)));
  if (!row) throw notFound();
  return row;
}

/** The row, locked until the transaction ends. */
export async function lockProject(tx: DbOrTx, actor: Actor, id: string) {
  const [row] = await tx
    .select()
    .from(project)
    .where(and(eq(project.id, id), eq(project.workspaceId, actor.workspaceId)))
    .for("update");
  if (!row) throw notFound();
  return row;
}

export async function listProjects(db: DbOrTx, actor: Actor) {
  const count = (part: "endpoints" | "flows") =>
    sql<number>`json_array_length(coalesce(${project.doc} -> ${sql.raw(`'${part}'`)}, '[]'::json))`;
  return db
    .select({
      id: project.id,
      name: project.name,
      about: sql<string | null>`${project.doc} ->> 'about'`,
      endpoints: count("endpoints"),
      flows: count("flows"),
      version: project.version,
      slug: project.slug,
      published: project.published,
      updatedAt: project.updatedAt,
      updatedFrom: project.updatedFrom,
      updatedBy: authUser.name,
    })
    .from(project)
    .leftJoin(authUser, eq(authUser.id, project.updatedBy))
    .where(eq(project.workspaceId, actor.workspaceId))
    .orderBy(desc(project.updatedAt));
}

/** Everything the menu and the overview of a project show. */
export async function projectOutline(db: DbOrTx, actor: Actor, id: string) {
  const row = await findProject(db, actor, id);
  const [person] = await db
    .select({ name: authUser.name })
    .from(authUser)
    .where(eq(authUser.id, row.updatedBy));
  return {
    id: row.id,
    slug: row.slug,
    published: row.published,
    version: row.version,
    newKeys: row.newKeys.length,
    canManage: canManage(actor, row),
    updatedAt: row.updatedAt,
    updatedFrom: row.updatedFrom,
    updatedBy: person?.name ?? null,
    watch: row.doc.watch ?? [],
    outline: outlineOf(row.doc),
  };
}

export async function projectEndpoint(
  db: DbOrTx,
  actor: Actor,
  id: string,
  slug: string,
) {
  const { doc } = await findProject(db, actor, id);
  const found = withSlugs(doc.endpoints ?? []).find(
    (item) => item.slug === slug,
  );
  if (!found)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such endpoint." });
  return found.endpoint;
}

export async function projectFlow(
  db: DbOrTx,
  actor: Actor,
  id: string,
  flowId: string,
) {
  const { doc } = await findProject(db, actor, id);
  const flow = doc.flows?.find((item) => item.id === flowId);
  if (!flow)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such flow." });
  const calls = new Set(flow.steps?.map((step) => step.call));
  return {
    flow,
    endpoints: withSlugs(doc.endpoints ?? []).filter(({ endpoint }) =>
      calls.has(`${endpoint.method} ${endpoint.path}`),
    ),
  };
}

async function freeAddress(tx: DbOrTx, name: string) {
  const base = suggestAddress(name);
  const taken = new Set(
    (
      await tx
        .select({ slug: project.slug })
        .from(project)
        .where(like(project.slug, `${base}%`))
    ).map((row) => row.slug),
  );
  let slug = base;
  for (let count = 2; taken.has(slug); count++) slug = `${base}-${count}`;
  return slug;
}

export async function createProject(
  db: Db,
  actor: Actor,
  input: unknown,
  from: ChangeSource,
) {
  const doc = parseDoc(input);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(project)
      .values({
        workspaceId: actor.workspaceId,
        name: doc.name,
        doc,
        slug: await freeAddress(tx, doc.name),
        createdBy: actor.userId,
        updatedBy: actor.userId,
        updatedFrom: from,
      })
      .returning();
    return row!;
  });
}

async function saveDoc(
  tx: DbOrTx,
  actor: Actor,
  before: ProjectRow,
  doc: ApiDoc,
  from: ChangeSource,
) {
  const old = new Set(partKeys(before.doc));
  const keys = partKeys(doc);
  // Nothing goes public without a person's yes, so what comes in after publishing waits.
  const added = before.firstPublishedAt
    ? keys.filter((key) => !old.has(key) && !before.leftOut.includes(key))
    : [];
  const [row] = await tx
    .update(project)
    .set({
      name: doc.name,
      doc,
      version: before.version + 1,
      leftOut: [...before.leftOut, ...added],
      newKeys: [
        ...before.newKeys.filter((key) => keys.includes(key)),
        ...added,
      ],
      updatedBy: actor.userId,
      updatedAt: new Date(),
      updatedFrom: from,
    })
    .where(eq(project.id, before.id))
    .returning();
  return row!;
}

/** Puts a whole description in place of the old one. */
export async function replaceDoc(
  db: Db,
  actor: Actor,
  id: string,
  input: unknown,
  options: { from: ChangeSource; baseVersion: number | null },
) {
  const doc = parseDoc(input);
  return db.transaction(async (tx) => {
    const before = await lockProject(tx, actor, id);
    if (
      options.baseVersion !== null &&
      options.baseVersion !== before.version
    ) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `The description changed since version ${options.baseVersion}. It is at version ${before.version} now.`,
      });
    }
    return saveDoc(tx, actor, before, doc, options.from);
  });
}

/** Saves only the parts in the patch, the way "roundtrip --save" does. */
export async function patchDoc(
  db: Db,
  actor: Actor,
  id: string,
  input: unknown,
  from: ChangeSource,
) {
  const patch = parsePatch(input);
  return db.transaction(async (tx) => {
    const before = await lockProject(tx, actor, id);
    const doc = applyPatch(before.doc, patch);
    refuseSecrets(doc);
    return saveDoc(tx, actor, before, doc, from);
  });
}

export async function deleteProject(db: Db, actor: Actor, id: string) {
  const row = await findProject(db, actor, id);
  requireManager(actor, row);
  await db.delete(project).where(eq(project.id, row.id));
}

export function requireManager(
  actor: Actor,
  row: Pick<ProjectRow, "createdBy">,
) {
  if (canManage(actor, row)) return;
  throw new TRPCError({
    code: "FORBIDDEN",
    message:
      "Only an owner or admin of the workspace, or the person who made the project, can do this.",
  });
}
