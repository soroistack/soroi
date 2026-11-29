// Turns Soroi Deploy on for one Soroi workspace. Other workspaces see "Deploy is not enabled".
// Run: pnpm workspace:enable owner@example.com
//      pnpm workspace:enable "Acme"            (exact workspace name)
//      pnpm workspace:enable 11f5ee98-…        (workspace id)
import { closeIdentityConnection } from "../../src/features/accounts/server/identity-db";
import { enableDeploy } from "../../src/features/workspaces/server/enable-deploy";
import { db, pool } from "../../src/platform/db";

const [target] = process.argv.slice(2);
if (!target) {
  console.error(
    "Usage: pnpm workspace:enable <owner e-mail | workspace name | workspace id>",
  );
  process.exit(1);
}

try {
  const result = await enableDeploy(db, target);
  if (result.ok) {
    console.log(
      result.created
        ? `Enabled Deploy for "${result.workspace.name}" (${result.workspace.id}).`
        : `Deploy was already enabled for "${result.workspace.name}" (${result.workspace.id}). The owner quota is set.`,
    );
  } else {
    console.error(result.message);
    if (result.reason === "ambiguous") {
      for (const choice of result.choices) {
        console.error(`  ${choice.id}  ${choice.name}`);
      }
    }
    process.exitCode = 1;
  }
} finally {
  await closeIdentityConnection();
  await pool.end();
}
