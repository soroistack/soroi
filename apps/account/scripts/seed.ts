import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";

// The shared demo people and workspaces. Every app's own seed adds its data to these workspaces.
export const DEMO_PASSWORD = "soroi-demo-2026";

const people = [
  { email: "mari@soroi.test", name: "Mari Tamm", role: "owner" },
  { email: "dev@soroi.test", name: "Dev Login", role: "admin" },
  { email: "jaan@soroi.test", name: "Jaan Kask", role: "member" },
  { email: "liis@soroi.test", name: "Liis Mets", role: "member" },
] as const;

await auth.migrate();
await pool.query(
  `delete from auth.workspaces where name in ('Acme', 'Side projects')`,
);

const ids: Record<string, string> = {};
for (const person of people) {
  const existing = await auth.users.byEmail(person.email);
  if (existing) await auth.users.delete(existing.id);
  const user = await auth.users.create({
    email: person.email,
    password: DEMO_PASSWORD,
    name: person.name,
    emailVerified: true,
  });
  ids[person.email] = user.id;
}

async function workspace(name: string, members: [string, string][]) {
  const { rows } = await pool.query<{ id: string }>(
    "insert into auth.workspaces (name) values ($1) returning id",
    [name],
  );
  for (const [email, role] of members) {
    await pool.query(
      "insert into auth.members (workspace_id, user_id, role) values ($1, $2, $3)",
      [rows[0]!.id, ids[email], role],
    );
  }
}

await workspace(
  "Acme",
  people.map((person) => [person.email, person.role]),
);
await workspace("Side projects", [["mari@soroi.test", "owner"]]);

await pool.end();
console.info(`Seeded. Sign in as mari@soroi.test, password ${DEMO_PASSWORD}.`);
