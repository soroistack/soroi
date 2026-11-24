import type { DbOrTx } from "~/platform/db";
import { listResources } from "~/features/cloud-resources/server/service";
import {
  dokkrServerIdOf,
  readDokkrProcess,
} from "~/features/dokkr-host/server/dokkr-process";
import { latestDokkrCopy } from "~/features/offsite-backups/server/service";

// Dokkr itself, shown as a built-in app on the server it runs on. It runs under pm2, not Docker,
// so Dokkr never deploys, stops or deletes it.
export async function getDokkrApp(db: DbOrTx, workspaceId: string) {
  const [dokkr, servers, backup] = await Promise.all([
    readDokkrProcess(),
    listResources(db, workspaceId, "server"),
    latestDokkrCopy(db),
  ]);
  return {
    serverId: dokkrServerIdOf(servers, dokkr.ipv4s),
    build: dokkr.build,
    memoryBytes: dokkr.memoryBytes,
    backup,
  };
}
