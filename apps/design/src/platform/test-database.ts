import { sql } from "drizzle-orm";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

// For *.test.ts files that need Postgres. `pnpm test` points POSTGRES_URL at soroi_design_test.
export async function resetDatabase() {
  await db.execute(
    sql`truncate table design.guest, design.share, design.component, design.option, design.prototype cascade`,
  );
  await db.execute(sql`delete from auth.workspaces`);
  await db.execute(sql`delete from auth.users`);
}

// A Soroi user with their own workspace, like Soroi Account makes them.
export async function seedPerson(name = "mari") {
  const user = await auth.users.create({
    name,
    email: `${name}@example.test`,
    emailVerified: true,
  });
  const [workspace] = (
    await db.execute<{ id: string }>(
      sql`insert into auth.workspaces (name) values (${name}) returning id`,
    )
  ).rows;
  if (!workspace) throw new Error("seed workspace failed");
  return { userId: user.id, workspaceId: workspace.id };
}
