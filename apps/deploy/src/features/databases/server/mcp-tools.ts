import { z } from "zod/v4";
import {
  getBackups,
  getConnectionInfo,
  getDatabaseDetail,
  listDatabaseSummaries,
} from "~/features/databases/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";

const idInput = z.object({
  id: z.uuid().describe("The database ID from list_databases."),
});

export const listDatabasesTool = defineMcpTool({
  name: "list_databases",
  title: "List databases",
  description:
    "Lists the workspace's managed Postgres databases: name, version, status, location, size, private host and whether public access is on.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const databases = await listDatabaseSummaries(db, workspace.id);
    return {
      text: `${databases.length} ${databases.length === 1 ? "database" : "databases"}.`,
      data: databases.map((database) => ({
        id: database.id,
        name: database.name,
        engine: database.engine,
        version: database.version,
        status: database.status,
        location: database.location,
        serverType: database.serverType,
        volumeGb: database.volumeGb,
        host: database.host,
        port: database.port,
        publicAccess: database.publicAccess,
      })),
    };
  },
});

export const getDatabaseTool = defineMcpTool({
  name: "get_database",
  title: "Get database",
  description:
    "Shows one managed database: status and its reason, size, disk use, access rules, last heartbeat, last test restore, recent agent commands and restores.",
  access: "read",
  input: idInput,
  run: async ({ db, workspace }, input) => {
    const database = await getDatabaseDetail(db, workspace.id, input.id);
    return {
      text: `Database "${database.name}" is ${database.status}.`,
      data: database,
    };
  },
});

export const getConnectionInfoTool = defineMcpTool({
  name: "get_connection_info",
  title: "Get connection info",
  description:
    "Returns host, port, database, user and sslmode of a managed database, and a connection URI without the password. Passwords are shown only once, in the Soroi Deploy UI.",
  access: "read",
  input: idInput,
  run: async ({ db, workspace }, input) => {
    const info = await getConnectionInfo(db, workspace.id, input.id);
    return {
      text: info.host
        ? `Connect to ${info.host}:${info.port}, database ${info.database}, user ${info.user}, sslmode=require.`
        : "The database has no address yet.",
      data: info,
    };
  },
});

export const listBackupsTool = defineMcpTool({
  name: "list_backups",
  title: "List database backups",
  description:
    "Lists the nightly backups of a managed database from the last 30 days: ID, status, time and size. restore_database takes the ID of an uploaded one as backupId.",
  access: "read",
  input: idInput,
  run: async ({ db, workspace }, input) => {
    const data = await getBackups(db, workspace.id, input.id);
    const ready = data.backups.filter((backup) => backup.status === "uploaded");
    return {
      text:
        ready.length > 0
          ? `${ready.length} ${ready.length === 1 ? "backup" : "backups"} to restore from.`
          : "No finished backup yet.",
      data,
    };
  },
});

export const databaseTools = [
  listDatabasesTool,
  getDatabaseTool,
  getConnectionInfoTool,
  listBackupsTool,
];
