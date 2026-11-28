import type { Route } from "~/features/apps/host-protocol";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import { and, asc, eq, isNull } from "drizzle-orm";
import { sealHostCommand } from "~/features/apps/server/host-commands";
import { App, AppDomain } from "~/features/apps/server/schema";
import { enqueueSealedCommand } from "~/features/databases/server/agent-commands";

// Every domain of every live app on the server. Caddy gets HTTPS for each one automatically.
export async function routesForServer(
  db: DbOrTx,
  appServerId: string,
): Promise<Route[]> {
  const rows = await db
    .select({
      domain: AppDomain.domain,
      appSlug: App.slug,
      port: App.port,
    })
    .from(AppDomain)
    .innerJoin(App, eq(App.id, AppDomain.appId))
    .where(and(eq(App.appServerId, appServerId), isNull(App.deletedAt)))
    .orderBy(asc(AppDomain.domain));
  return rows;
}

// Sends the full route table. The agent replaces Caddy's config with it, so order does not matter.
export async function queueRoutes(
  db: DbOrTx,
  appServerId: string,
  box: SecretBox,
  planId?: string,
) {
  const routes = await routesForServer(db, appServerId);
  return enqueueSealedCommand(db, {
    target: { appServerId },
    type: "applyRoutes",
    payload: sealHostCommand({ type: "applyRoutes", routes }, box),
    planId,
  });
}
