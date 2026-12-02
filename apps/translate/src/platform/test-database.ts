import { sql } from "drizzle-orm";
import { createProject } from "~/features/projects/server/service";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

// For *.test.ts files that need Postgres. `pnpm test` points POSTGRES_URL at soroi_translate_test.
export async function resetDatabase() {
  await db.execute(
    sql`truncate table translate.branch_text, translate.branch_key, translate.branch, translate.key_location, translate.key_comment, translate.overlay_grant, translate.revision, translate.change_set, translate.translation, translate.translation_key, translate.api_token, translate.project_locale, translate.project cascade`,
  );
  await db.execute(sql`delete from auth.workspaces`);
  await db.execute(sql`delete from auth.users`);
}

// A Soroi user and workspace, like Soroi Account makes them, and one project in that workspace.
export async function seedProject(slug = "shop") {
  const user = await auth.users.create({
    name: "Mari Maasikas",
    email: `${slug}@example.test`,
    emailVerified: true,
  });
  const [workspace] = (
    await db.execute<{ id: string }>(
      sql`insert into auth.workspaces (name) values (${slug}) returning id`,
    )
  ).rows;
  if (!workspace) throw new Error("seed workspace failed");
  const created = await createProject(
    db,
    {
      name: "Shop",
      slug,
      sourceLocale: "et",
      locales: [
        { code: "et", name: "Estonian" },
        { code: "en", name: "English" },
        { code: "ru", name: "Russian" },
      ],
    },
    user.id,
    workspace.id,
  );
  if (!created.ok) throw new Error("seed project failed");
  return {
    projectId: created.project.id,
    userId: user.id,
    workspaceId: workspace.id,
  };
}
