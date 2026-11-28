import type { DbOrTx } from "~/platform/db";
import { listResources } from "~/features/cloud-resources/server/service";
import {
  dokkrServerIdOf,
  readDokkrProcess,
} from "~/features/dokkr-host/server/dokkr-process";
import { latestDokkrCopy } from "~/features/offsite-backups/server/service";
import { env } from "~/platform/env";

// Dokkr itself, shown as a built-in app on the server it runs on. It runs under pm2, not Docker,
// so Dokkr never deploys, stops or deletes it.
export async function getDokkrApp(db: DbOrTx, workspaceId: string) {
  const [dokkr, servers, backup] = await Promise.all([
    readDokkrProcess(),
    listResources(db, workspaceId, "server"),
    latestDokkrCopy(db),
  ]);
  const serverId = dokkrServerIdOf(servers, dokkr.ipv4s);
  return {
    serverId,
    serverName: servers.find((server) => server.id === serverId)?.name ?? null,
    domain: new URL(env.BASE_URL).host,
    build: dokkr.build,
    deploys: dokkr.deploys,
    memoryBytes: dokkr.memoryBytes,
    backup,
  };
}
