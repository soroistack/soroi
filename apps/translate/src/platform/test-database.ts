import { sql } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { createProject } from "~/features/projects/server/service";
import { db } from "~/platform/db";

// For *.test.ts files that need Postgres. `pnpm test` points POSTGRES_URL at copydeck_test.
export async function resetDatabase() {
  await db.execute(
    sql`truncate table key_location, key_comment, overlay_grant, revision, change_set, translation, translation_key, api_token, project_locale, project, session, account, "user" cascade`,
  );
}

export async function seedProject(slug = "shop") {
  const userId = `user-${slug}`;
  await db.insert(user).values({
    id: userId,
    name: "Mari Maasikas",
    email: `${slug}@example.test`,
  });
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
    userId,
  );
  if (!created.ok) throw new Error("seed project failed");
  return { projectId: created.project.id, userId };
}
