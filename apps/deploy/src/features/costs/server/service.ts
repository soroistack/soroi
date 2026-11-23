import type { PricingCache } from "~/features/billing/server/pricing-cache";
import type { DbOrTx } from "~/platform/db";
import { includesPlatformOwner } from "~/features/accounts/server/service";
import {
  priceCostOverview,
  priceServerType,
} from "~/features/billing/server/service";
import {
  bucketsAllowedForUser,
  countWorkspaceBuckets,
} from "~/features/buckets/server/service";
import {
  listResources,
  withoutManaged,
} from "~/features/cloud-resources/server/service";
import { isOwnServer } from "~/features/servers/servers";

export interface CostDeps {
  // Tests pass a price list backed by the fake API.
  pricing?: PricingCache;
  // Defaults to DOKKR_SERVER_TYPE and DOKKR_SERVER_LOCATION.
  dokkrServer?: { serverType: string; location: string } | null;
}

// Buckets are owner-only, so everyone else gets no bucket count at all.
async function bucketCount(db: DbOrTx, workspaceId: string, userId: string) {
  if (!(await bucketsAllowedForUser(db, userId))) return null;
  return countWorkspaceBuckets(db, workspaceId);
}

// The monthly cost of the workspace's cloud resources at today's list prices. Excludes VAT.
export async function getCostOverview(
  db: DbOrTx,
  input: { workspaceId: string; userId: string },
  deps: CostDeps = {},
) {
  const { workspaceId } = input;
  const [
    servers,
    volumes,
    primaryIps,
    floatingIps,
    loadBalancers,
    images,
    buckets,
  ] = await Promise.all([
    listResources(db, workspaceId, "server"),
    listResources(db, workspaceId, "volume"),
    listResources(db, workspaceId, "primary_ip"),
    listResources(db, workspaceId, "floating_ip"),
    listResources(db, workspaceId, "load_balancer"),
    listResources(db, workspaceId, "image"),
    bucketCount(db, workspaceId, input.userId),
  ]);
  const prices = await priceCostOverview(
    {
      // The person's provider bills an own server, not Dokkr.
      servers: withoutManaged(servers).filter(
        (server) => !isOwnServer(server.data),
      ),
      volumes: withoutManaged(volumes),
      primaryIps: withoutManaged(primaryIps),
      floatingIps: withoutManaged(floatingIps),
      loadBalancers: withoutManaged(loadBalancers),
      images: withoutManaged(images),
    },
    deps.pricing,
  ).catch((error: unknown) => {
    // The page says prices are unavailable instead of failing.
    console.error("Prices are unavailable for the cost overview", error);
    return null;
  });
  return {
    prices,
    bucketCount: buckets,
    dokkrServer: await dokkrServerCost(db, input.userId, deps),
  };
}

// The server Dokkr itself runs on. Only the superadmin pays for it, so only they see it.
async function dokkrServerCost(db: DbOrTx, userId: string, deps: CostDeps) {
  const setting =
    deps.dokkrServer === undefined
      ? await dokkrServerFromEnv()
      : deps.dokkrServer;
  if (!setting) return null;
  const { serverType, location } = setting;
  if (!(await includesPlatformOwner(db, [userId]))) return null;
  const monthlyCents = await priceServerType(
    { serverType, location },
    deps.pricing,
  ).catch((error: unknown) => {
    console.error("No price for Dokkr's own server", error);
    return null;
  });
  return { serverType, location, monthlyCents };
}

export type CostOverviewView = Awaited<ReturnType<typeof getCostOverview>>;

async function dokkrServerFromEnv() {
  const { env } = await import("~/platform/env");
  return env.DOKKR_SERVER_TYPE && env.DOKKR_SERVER_LOCATION
    ? { serverType: env.DOKKR_SERVER_TYPE, location: env.DOKKR_SERVER_LOCATION }
    : null;
}
