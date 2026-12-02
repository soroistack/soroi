import type { z } from "zod/v4";
import type {
  createProjectSchema,
  localeInputSchema,
} from "~/features/projects/projects";
import type { DbOrTx } from "~/platform/db";
import { and, asc, desc, eq, inArray, max } from "drizzle-orm";
import { project, projectLocale } from "~/features/projects/server/schema";
import { getProjectStats } from "~/features/translations/server/queries";
import {
  changeSet,
  translation,
  translationKey,
} from "~/features/translations/server/schema";

export type ProjectRecord = typeof project.$inferSelect & {
  locales: { code: string; name: string }[];
};

async function localesOf(db: DbOrTx, projectId: string) {
  return db
    .select({ code: projectLocale.code, name: projectLocale.name })
    .from(projectLocale)
    .where(eq(projectLocale.projectId, projectId))
    .orderBy(asc(projectLocale.position));
}

export async function getProjectBySlug(
  db: DbOrTx,
  slug: string,
): Promise<ProjectRecord | null> {
  const [row] = await db.select().from(project).where(eq(project.slug, slug));
  if (!row) return null;
  return { ...row, locales: await localesOf(db, row.id) };
}

export async function getProjectById(
  db: DbOrTx,
  id: string,
): Promise<ProjectRecord | null> {
  const [row] = await db.select().from(project).where(eq(project.id, id));
  if (!row) return null;
  return { ...row, locales: await localesOf(db, row.id) };
}

export async function listProjects(db: DbOrTx, workspaceId: string) {
  const rows = await db
    .select()
    .from(project)
    .where(eq(project.workspaceId, workspaceId))
    .orderBy(asc(project.name));
  const locales = await db
    .select()
    .from(projectLocale)
    .orderBy(asc(projectLocale.position));
  const stats = await getProjectStats(
    db,
    rows.map((row) => row.id),
  );
  const lastChanges = await db
    .select({ projectId: changeSet.projectId, at: max(changeSet.createdAt) })
    .from(changeSet)
    .groupBy(changeSet.projectId);
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    sourceLocale: row.sourceLocale,
    locales: locales
      .filter((locale) => locale.projectId === row.id)
      .map(({ code, name }) => ({ code, name })),
    stats: stats.get(row.id) ?? { keys: 0, branches: 0, stale: 0, filled: {} },
    lastChangeAt:
      lastChanges.find((change) => change.projectId === row.id)?.at ?? null,
  }));
}

export async function createProject(
  db: DbOrTx,
  input: z.output<typeof createProjectSchema>,
  userId: string,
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
        sourceLocale: input.sourceLocale,
        workspaceId,
        createdById: userId,
      })
      .returning();
    if (!created) throw new Error("Project insert returned nothing");
    await tx.insert(projectLocale).values(
      input.locales.map((locale, position) => ({
        projectId: created.id,
        code: locale.code,
        name: locale.name,
        position,
      })),
    );
    return { ok: true as const, project: created };
  });
}

export async function renameProject(
  db: DbOrTx,
  projectId: string,
  name: string,
) {
  await db.update(project).set({ name }).where(eq(project.id, projectId));
}

export async function addLocale(
  db: DbOrTx,
  projectId: string,
  locale: z.output<typeof localeInputSchema>,
) {
  const existing = await localesOf(db, projectId);
  if (existing.some((row) => row.code === locale.code)) {
    return { ok: false as const, reason: "exists" as const };
  }
  const [last] = await db
    .select({ position: projectLocale.position })
    .from(projectLocale)
    .where(eq(projectLocale.projectId, projectId))
    .orderBy(desc(projectLocale.position))
    .limit(1);
  await db.insert(projectLocale).values({
    projectId,
    code: locale.code,
    name: locale.name,
    position: (last?.position ?? -1) + 1,
  });
  return { ok: true as const };
}

// Removing a language deletes its texts. The revisions stay, so the history still shows them.
export async function removeLocale(
  db: DbOrTx,
  projectId: string,
  code: string,
) {
  const current = await getProjectById(db, projectId);
  if (!current) return { ok: false as const, reason: "not_found" as const };
  if (current.sourceLocale === code)
    return { ok: false as const, reason: "source" as const };
  await db.transaction(async (tx) => {
    const keyIds = tx
      .select({ id: translationKey.id })
      .from(translationKey)
      .where(eq(translationKey.projectId, projectId));
    await tx
      .delete(translation)
      .where(
        and(eq(translation.locale, code), inArray(translation.keyId, keyIds)),
      );
    await tx
      .delete(projectLocale)
      .where(
        and(
          eq(projectLocale.projectId, projectId),
          eq(projectLocale.code, code),
        ),
      );
  });
  return { ok: true as const };
}
