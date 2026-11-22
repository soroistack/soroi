import type { PricingCache } from "~/features/billing/server/pricing-cache";
import type { DbOrTx } from "~/platform/db";
import { priceCostOverview } from "~/features/billing/server/service";
import {
  bucketsAllowedForUser,
  countWorkspaceBuckets,
} from "~/features/buckets/server/service";
import {
  listResources,
  withoutManaged,
} from "~/features/cloud-resources/server/service";

export interface CostDeps {
  // Tests pass a price list backed by the fake API.
  pricing?: PricingCache;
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
      servers: withoutManaged(servers),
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
  return { prices, bucketCount: buckets };
}

export type CostOverviewView = Awaited<ReturnType<typeof getCostOverview>>;
