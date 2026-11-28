import { sql } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { createProject } from "~/features/projects/server/service";
import { db } from "~/platform/db";

// For *.test.ts files that need Postgres. `pnpm test` points POSTGRES_URL at kata_test.
export async function resetDatabase() {
  await db.execute(
    sql`truncate table asset, design_change, design_token, node, page, api_token, project, session, account, "user" cascade`,
  );
}

export async function seedProject(slug = "bakery") {
  const userId = `user-${slug}`;
  await db.insert(user).values({
    id: userId,
    name: "Mari Maasikas",
    email: `${slug}@example.test`,
  });
  const created = await createProject(
    db,
    { name: "Kalda Bakery", slug },
    userId,
  );
  if (!created.ok) throw new Error("seed project failed");
  return { projectId: created.project.id, pageId: created.pageId, userId };
}
