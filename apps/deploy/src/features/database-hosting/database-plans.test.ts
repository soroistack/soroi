import { describe, expect, it, vi } from "vitest";
import { createPricingCache } from "~/features/billing/server/pricing-cache";
import {
  buildServerQuote,
  buildVolumeQuote,
} from "~/features/billing/server/quote";
import { databaseHostingText } from "~/features/database-hosting/database-hosting-text";
import {
  databasePlans,
  SIZE_SPECS,
} from "~/features/database-hosting/database-plans";
import {
  DATABASE_SIZE_NAMES,
  DATABASE_SIZES,
} from "~/features/databases/databases";
import { getDatabasePlanPrices } from "~/features/databases/server/service";
import {
  buildTools,
  registeredTools,
} from "~/features/mcp/server/tool-registry";
import { operationRegistry } from "~/features/operations/server/registry";
import {
  FAKE_SERVER_TYPES,
  fakePricing,
} from "~/providers/hetzner/fake/catalog";
import { toPricing } from "~/providers/hetzner/resources/pricing";

// The quote reads the markup from env. 20 % is the default.
vi.mock("~/platform/env", () => ({
  env: {
    DOKKR_MARKUP_PCT: 20,
    ENCRYPTION_KEYS: ["v1:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="],
  },
}));

const storage = {
  accessKey: "AKTEST",
  secretKey: "s3-secret-key-value",
  buckets: { hel1: "backups-hel1", fsn1: "backups-fsn1" },
  endpointTemplate: "https://{location}.your-objectstorage.com",
  uriStyle: "host" as const,
};

function fakeDeps() {
  return {
    pricing: createPricingCache({
      fetchPricing: () => Promise.resolve(toPricing(fakePricing())),
      now: () => 0,
    }),
  } as Parameters<typeof getDatabasePlanPrices>[0];
}

describe("SIZE_SPECS", () => {
  it("match the CPU and memory of each preset's server type", () => {
    for (const name of DATABASE_SIZE_NAMES) {
      const type = FAKE_SERVER_TYPES.find(
        (entry) => entry.name === DATABASE_SIZES[name].serverType,
      );
      expect(type, name).toBeDefined();
      expect(SIZE_SPECS[name]).toEqual({
        cores: type?.cores,
        memoryGb: type?.memory,
      });
    }
  });
});

describe("getDatabasePlanPrices", () => {
  it("quotes every preset like billing does, in the default location", async () => {
    const prices = await getDatabasePlanPrices(fakeDeps(), storage);
    const catalog = {
      pricing: toPricing(fakePricing()),
      markupBasisPoints: 2000,
    };
    expect(prices.location).toBe("fsn1");
    expect(prices.sizes.map((size) => size.name)).toEqual(DATABASE_SIZE_NAMES);
    for (const size of prices.sizes) {
      const preset = DATABASE_SIZES[size.name];
      const server = buildServerQuote(catalog, {
        serverType: preset.serverType,
        location: "fsn1",
        primaryIpv4: true,
        primaryIpv6: true,
        backups: false,
      });
      const volume = buildVolumeQuote(catalog, {
        sizeGb: preset.volumeGb,
        location: "fsn1",
      });
      expect(size.monthlyCents, size.name).toBe(
        server.monthlyCents + volume.monthlyCents,
      );
    }
  });

  it("uses a location with backup storage when the default has none", async () => {
    const prices = await getDatabasePlanPrices(fakeDeps(), {
      ...storage,
      buckets: { hel1: "backups-hel1" },
    });
    expect(prices.location).toBe("hel1");
  });
});

describe("databasePlans", () => {
  it("lists every preset, with prices when they are known", () => {
    const plans = databasePlans({
      sizes: [{ name: "small", monthlyCents: 737 }],
    });
    expect(plans.map((plan) => plan.name)).toEqual(DATABASE_SIZE_NAMES);
    expect(plans[0]).toEqual({
      name: "small",
      cores: 2,
      memoryGb: 4,
      diskGb: 20,
      monthlyCents: 737,
    });
    expect(plans[1]?.monthlyCents).toBeNull();
    expect(
      databasePlans(null).every((plan) => plan.monthlyCents === null),
    ).toBe(true);
  });
});

describe("agent section", () => {
  it("names only tools that Soroi Deploy's MCP server has", () => {
    const names = new Set(
      buildTools(operationRegistry, registeredTools).map((tool) => tool.name),
    );
    for (const tool of databaseHostingText.agent.tools) {
      expect(names, tool).toContain(tool);
    }
  });
});
