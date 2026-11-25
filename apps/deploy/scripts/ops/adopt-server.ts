// Takes over an own server that now runs in the workspace's Hetzner project, as if Dokkr had
// launched it: labels, firewalls, the normal server record. Apps and the agent keep running.
// Run: pnpm server:adopt apps-1          shows the plan
//      pnpm server:adopt apps-1 --yes    runs it as the system, with audit events
import { findResourcesByIdOrName } from "../../src/features/cloud-resources/server/service";
import {
  executePlan,
  planOperation,
} from "../../src/features/operations/server/service";
import { serverOperations } from "../../src/features/servers/server/operations";
import { isOwnServer } from "../../src/features/servers/servers";
import { getWorkspaceRow } from "../../src/features/workspaces/server/service";
import { db, pool } from "../../src/platform/db";

const args = process.argv.slice(2);
const confirmed = args.includes("--yes");
const [idOrName] = args.filter((arg) => arg !== "--yes");

async function main() {
  if (!idOrName) {
    console.error("Usage: pnpm server:adopt <server name or ID> [--yes]");
    return 1;
  }
  const own = (await findResourcesByIdOrName(db, "server", idOrName)).filter(
    (row) => isOwnServer(row.data),
  );
  const [server] = own;
  if (!server?.workspaceId || own.length > 1) {
    console.error(
      own.length > 1
        ? `${own.length} own servers are named "${idOrName}". Pass the server ID.`
        : `No own server "${idOrName}".`,
    );
    return 1;
  }
  const workspace = await getWorkspaceRow(db, server.workspaceId);
  if (!workspace) throw new Error(`Workspace ${server.workspaceId} is gone.`);
  const input = { id: server.id };
  const actor = { type: "system" as const };

  const draft = await serverOperations.adopt.plan(
    { db, workspace, actor },
    input,
  );
  console.log(draft.summary);
  for (const effect of draft.effects) console.log(`- ${effect}`);
  if (!confirmed) {
    console.log("\nNothing changed. Run again with --yes to do this.");
    return 0;
  }

  const planned = await planOperation(db, {
    workspace,
    actor,
    operation: "server.adopt",
    input,
  });
  if (!planned.ok) {
    console.error(planned.message);
    return 1;
  }
  const executed = await executePlan(db, {
    planId: planned.plan.id,
    workspace,
    actor,
  });
  if (!executed.ok) {
    console.error(executed.message);
    return 1;
  }
  console.log(`\nDone (plan ${planned.plan.id}):`);
  console.log(JSON.stringify(executed.result, null, 2));
  return 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
