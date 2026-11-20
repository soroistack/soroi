import type { DbOrTx } from "~/platform/db";
import { readHostStats } from "~/features/dokkr-host/server/host-stats";
import { latestDokkrCopy } from "~/features/offsite-backups/server/service";

export async function getDokkrHost(db: DbOrTx) {
  const [stats, backup] = await Promise.all([
    readHostStats(),
    latestDokkrCopy(db),
  ]);
  return { ...stats, backup };
}
