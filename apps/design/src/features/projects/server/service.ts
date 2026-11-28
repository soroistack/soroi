import type { z } from "zod/v4";
import type {
  createProjectSchema,
  projectSettingsSchema,
} from "~/features/projects/projects";
import type { DbOrTx } from "~/platform/db";
import { and, asc, count, eq, sql } from "drizzle-orm";
import { getDocument } from "~/features/design/server/queries";
import { node, page } from "~/features/design/server/schema";
import { previewOf } from "~/features/projects/preview";
import { project } from "~/features/projects/server/schema";

export type ProjectRecord = typeof project.$inferSelect;

// Only finds projects of the given Soroi workspace, so nobody reaches another team's design.
export async function getProjectBySlug(
  db: DbOrTx,
  slug: string,
  workspaceId: string,
) {
  const [row] = await db
    .select()
    .from(project)
    .where(and(eq(project.slug, slug), eq(project.workspaceId, workspaceId)));
  return row ?? null;
}

export async function listProjects(db: DbOrTx, workspaceId: string) {
  const rows = await db
    .select()
    .from(project)
    .where(eq(project.workspaceId, workspaceId))
    .orderBy(asc(project.name));
  const screens = await db
    .select({ projectId: node.projectId, count: count() })
    .from(node)
    .where(
      sql`${node.parentId} is null and ${node.type} = 'frame' and (${node.props} ->> 'isComponent') is distinct from 'true'`,
    )
    .groupBy(node.projectId);
  const components = await db
    .select({ projectId: node.projectId, count: count() })
    .from(node)
    .where(sql`(${node.props} ->> 'isComponent')::boolean is true`)
    .groupBy(node.projectId);
  const countFor = (list: { projectId: string; count: number }[], id: string) =>
    list.find((item) => item.projectId === id)?.count ?? 0;
  const previews = await Promise.all(
    rows.map(async (row) => previewOf(await getDocument(db, row.id))),
  );
  return rows.map((row, position) => ({
    preview: previews[position] ?? null,
    id: row.id,
    slug: row.slug,
    name: row.name,
    updatedAt: row.updatedAt,
    screens: countFor(screens, row.id),
    components: countFor(components, row.id),
  }));
}

export async function createProject(
  db: DbOrTx,
  input: z.output<typeof createProjectSchema>,
  userId: string | null,
  workspaceId: string,
) {
  return db.transaction(async (tx) => {
    const [taken] = await tx
      .select({ id: project.id })
      .from(project)
      .where(eq(project.slug, input.slug));
    if (taken) return { ok: false as const, reason: "slug_taken" as const };
    const [created] = await tx
      .insert(project)
      .values({
        name: input.name,
        slug: input.slug,
        workspaceId,
        createdById: userId,
      })
      .returning();
    if (!created) throw new Error("Project insert returned nothing");
    const pageId = crypto.randomUUID();
    await tx.insert(page).values({
      id: pageId,
      projectId: created.id,
      name: "Page 1",
      position: 0,
    });
    return { ok: true as const, project: created, pageId };
  });
}

export async function updateProjectSettings(
  db: DbOrTx,
  projectId: string,
  input: z.output<typeof projectSettingsSchema>,
) {
  await db
    .update(project)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(project.id, projectId));
}
