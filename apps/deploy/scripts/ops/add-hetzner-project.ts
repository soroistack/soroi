// Gives Dokkr a Hetzner Cloud project to create servers in. Run it once, before the first server.
// Run: pnpm hetzner:add-project apps            (servers and apps)
//      pnpm hetzner:add-project backups --backups (a separate project for database backups)
// The API token (Read & Write) comes from HETZNER_TOKEN, or the script asks for it.
import { addProject } from "../../src/features/project-pool/server/service";
import { db, pool } from "../../src/platform/db";
import { validateProjectToken } from "../../src/providers/hetzner/project-clients";
import { readSecret } from "./read-secret";

const args = process.argv.slice(2);
const backups = args.includes("--backups");
const [name = backups ? "backups" : "apps"] = args.filter(
  (arg) => !arg.startsWith("--"),
);

try {
  const token = await readSecret("HETZNER_TOKEN", "Hetzner API token: ");
  const result = await addProject(
    db,
    {
      name,
      purpose: backups ? "backups" : "workspaces",
      maxWorkspaces: 1,
      acceptsWorkspaces: !backups,
      token,
    },
    validateProjectToken,
  );
  if (result.ok) {
    console.log(`Added Hetzner project "${result.project.name}".`);
  } else {
    console.error(
      result.reason === "name_taken"
        ? `A project named "${name}" exists already.`
        : `Hetzner refused the token: ${result.message}`,
    );
    process.exitCode = 1;
  }
} finally {
  await pool.end();
}
