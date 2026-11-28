import { sql } from "drizzle-orm";
import { createProject } from "~/features/projects/server/service";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

// For *.test.ts files that need Postgres. `pnpm test` points POSTGRES_URL at soroi_design_test.
export async function resetDatabase() {
  await db.execute(
    sql`truncate table design.asset, design.design_change, design.design_token, design.node, design.page, design.api_token, design.project cascade`,
  );
  await db.execute(sql`delete from auth.workspaces`);
  await db.execute(sql`delete from auth.users`);
}

// A Soroi user and workspace, like Soroi Account makes them, and one project in that workspace.
export async function seedProject(slug = "bakery") {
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
    { name: "Kalda Bakery", slug },
    user.id,
    workspace.id,
  );
  if (!created.ok) throw new Error("seed project failed");
  return {
    projectId: created.project.id,
    pageId: created.pageId,
    userId: user.id,
    workspaceId: workspace.id,
  };
}
