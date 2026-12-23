// One-time move of running apps from the shared "dokkr" Docker network to their own networks.
// Each app gets a restart deployment: its live image starts in a new container on the app's
// network and takes over like any deploy. Apps with a deploy queued or running are skipped,
// because that deploy moves them. Safe to run again.
// Run after the app servers' agents updated: pnpm apps:own-networks           (lists the apps)
//                                           pnpm apps:own-networks --apply   (queues the restarts)
//                                           --only a,b                       (only these app slugs)
import { and, asc, isNotNull, isNull } from "drizzle-orm";

import { queueEnvRestart } from "../../src/features/apps/server/deployments";
import { App } from "../../src/features/apps/server/schema";
import { defaultSecretBox } from "../../src/features/databases/server/service";
import { db, pool } from "../../src/platform/db";

const apply = process.argv.includes("--apply");
const onlyAt = process.argv.indexOf("--only");
const only =
  onlyAt === -1 ? null : new Set((process.argv[onlyAt + 1] ?? "").split(","));

try {
  const all = await db
    .select({ id: App.id, name: App.name, slug: App.slug })
    .from(App)
    .where(and(isNull(App.deletedAt), isNotNull(App.currentDeploymentId)))
    .orderBy(asc(App.slug));
  const apps = only ? all.filter((app) => only.has(app.slug)) : all;
  if (!apply) {
    for (const app of apps) console.log(`  ${app.slug}  ${app.name}`);
    console.log(
      `${apps.length} running apps. Run again with --apply to restart them on their own networks.`,
    );
  } else {
    const box = await defaultSecretBox();
    for (const app of apps) {
      const restart = await queueEnvRestart(
        db,
        { appId: app.id, userId: null, onlyWhenIdle: true },
        { box, now: new Date() },
      );
      console.log(
        restart?.deployment
          ? `Queued a restart of ${app.slug} (${restart.deployment.id}).`
          : `Skipped ${app.slug}: a deploy is on its way.`,
      );
    }
  }
} finally {
  await pool.end();
}
