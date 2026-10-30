import type {
  PricingCache,
  StorageBoxTypeCache,
} from "~/features/billing/server/pricing-cache";
import type {
  QuoteCatalog,
  StorageBoxCatalog,
} from "~/features/billing/server/quote";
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
import {
  createHetznerProvider,
  createHetznerStorageBoxProvider,
} from "~/providers/hetzner/capabilities";
import { createProjectClients } from "~/providers/hetzner/project-clients";

// Every project in the pool sees the same price list. Any "workspaces" project can load it.
export async function fetchPoolPricing(conn: DbOrTx): Promise<Pricing> {
  const { cloud } = await poolProjectClients(conn);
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

async function poolProjectClients(conn: DbOrTx) {
  const projects = await listProjects(conn);
  const project =
    projects.find((entry) => entry.purpose === "workspaces") ?? projects[0];
  if (!project) {
    throw new Error("Prices are unavailable: the project pool is empty.");
  }
  const token = await getProjectToken(conn, project.id);
  return createProjectClients({ projectId: project.id, token });
}

let sharedStorageBoxCache: StorageBoxTypeCache | null = null;

function poolStorageBoxTypeCache() {
  sharedStorageBoxCache ??= createPricingCache({
    fetchPricing: async () => {
      const { storageBox } = await poolProjectClients(db);
      return createHetznerStorageBoxProvider(
        storageBox.withPriority("background"),
      ).listStorageBoxTypes();
    },
    now: () => Date.now(),
  });
  return sharedStorageBoxCache;
}

export async function loadStorageBoxCatalog(
  cache: StorageBoxTypeCache = poolStorageBoxTypeCache(),
): Promise<StorageBoxCatalog> {
  return {
    storageBoxTypes: await cache.get(),
    markupBasisPoints: markupToBasisPoints(env.ORBIT_MARKUP_PCT),
  };
}

export async function loadQuoteCatalog(
  cache: PricingCache = poolPricingCache(),
): Promise<QuoteCatalog> {
  return {
    pricing: await cache.get(),
    markupBasisPoints: markupToBasisPoints(env.ORBIT_MARKUP_PCT),
  };
}
