import type { PricingCache } from "~/features/billing/server/pricing-cache";
import type { QuoteCatalog } from "~/features/billing/server/quote";
import type { DbOrTx } from "~/platform/db";
import type { Pricing } from "~/providers/hetzner/resources/pricing";
import { createPricingCache } from "~/features/billing/server/pricing-cache";
import { markupToBasisPoints } from "~/features/billing/server/selling-price";
import {
  getProjectToken,
  listProjects,
} from "~/features/project-pool/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createProjectClients } from "~/providers/hetzner/project-clients";

// Every project in the pool sees the same price list. Any "workspaces" project can load it.
export async function fetchPoolPricing(conn: DbOrTx): Promise<Pricing> {
  const projects = await listProjects(conn);
  const project =
    projects.find((entry) => entry.purpose === "workspaces") ?? projects[0];
  if (!project) {
    throw new Error("Prices are unavailable: the project pool is empty.");
  }
  const token = await getProjectToken(conn, project.id);
  const { cloud } = createProjectClients({ projectId: project.id, token });
  return createHetznerProvider(cloud.withPriority("background")).getPricing();
}

let sharedCache: PricingCache | null = null;

// Created on first use, so importing this module has no side effects.
function poolPricingCache() {
  sharedCache ??= createPricingCache({
    fetchPricing: () => fetchPoolPricing(db),
    now: () => Date.now(),
  });
  return sharedCache;
}

export async function loadQuoteCatalog(
  cache: PricingCache = poolPricingCache(),
): Promise<QuoteCatalog> {
  return {
    pricing: await cache.get(),
    markupBasisPoints: markupToBasisPoints(env.ORBIT_MARKUP_PCT),
  };
}
