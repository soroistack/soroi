// Moves Dokkr's better-auth people, workspaces and agent tokens onto Soroi Account.
// Production switch step 5 (docs/plans/deploy-central-login.md), after migration 1.
// Dry run by default: it runs everything in two transactions and rolls both back.
// Run: pnpm identity:import [--owner you@example.com] [--apply]
// Needs POSTGRES_URL (Deploy) and IDENTITY_DATABASE_URL (Soroi Account) in .env.
import {
  identityDb,
  closeIdentityConnection,
} from "../../src/features/accounts/server/identity-db";
import { importSoroiIdentity } from "../../src/features/accounts/server/identity-import";
import { db, pool } from "../../src/platform/db";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const ownerIndex = args.indexOf("--owner");
const ownerEmail = ownerIndex >= 0 ? args[ownerIndex + 1] : undefined;

try {
  const result = await importSoroiIdentity(db, await identityDb(), {
    ownerEmail,
    apply,
  });
  if (!result.ok) {
    console.error(result.message);
    process.exitCode = 1;
  } else {
    const { report } = result;
    console.log(
      apply ? "Applied:" : "Dry run, nothing changed. Add --apply to write:",
    );
    console.log(`Owner: ${report.ownerEmail}`);
    for (const person of report.people) {
      console.log(
        `Person ${person.email}: ${person.from} -> ${person.to}${person.created ? " (new Soroi user)" : ""}`,
      );
    }
    for (const workspace of report.workspaces) {
      console.log(
        `Workspace "${workspace.name}" ${workspace.id}${workspace.created ? " (new in Soroi)" : ""}`,
      );
    }
    for (const [column, count] of Object.entries(report.rowsRemapped)) {
      if (count > 0) console.log(`Remapped ${count} rows in ${column}`);
    }
    console.log(`OAuth clients copied: ${report.oauthClients}`);
    for (const client of report.refusedClients) {
      console.log(
        `Refused OAuth client "${client.name ?? client.clientId}" ${client.clientId}: its redirect address ${client.problem}`,
      );
    }
    console.log(`OAuth tokens copied: ${report.oauthTokens}`);
  }
} finally {
  await closeIdentityConnection();
  await pool.end();
}
