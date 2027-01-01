import { z } from "zod/v4";
import { listAppDatabasesForTool } from "~/features/app-databases/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import { latestCopies } from "~/features/offsite-backups/server/service";

export const listAppDatabasesTool = defineMcpTool({
  name: "list_app_databases",
  title: "List app databases",
  description:
    "Lists the shared Postgres of each app server: status, version, memory limit, each app's database and role (never passwords), sizes, the nightly locked copy of each database (lockedCopy: lastStatus, lastAt, lastError and lastUploadedAt, the last copy that made it; null without one in the last 30 days), backups with labels and the point-in-time window, a restored copy if one exists, and the apps with a role in another app's database (share_app_database: role, env var, status). Apps reach it as dokkr-postgres:5432 through DATABASE_URL. Use the IDs with backup_shared_postgres, restore_shared_postgres_copy and copy_database_from_restore.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const instances = await listAppDatabasesForTool(db, workspace.id);
    const count = instances.reduce(
      (sum, instance) => sum + instance.databases.length,
      0,
    );
    return {
      text: `${instances.length} shared ${instances.length === 1 ? "Postgres" : "Postgres instances"} with ${count} ${count === 1 ? "database" : "databases"}.`,
      data: await Promise.all(
        instances.map(async (instance) => {
          const copies = await latestCopies(db, {
            workspaceId: workspace.id,
            instanceId: instance.id,
            now: new Date(),
          });
          return {
            ...instance,
            databases: instance.databases.map((database) => ({
              ...database,
              lockedCopy:
                copies.find((copy) => copy.database === database.name) ?? null,
            })),
          };
        }),
      ),
    };
  },
});

export const appDatabaseTools = [listAppDatabasesTool];
