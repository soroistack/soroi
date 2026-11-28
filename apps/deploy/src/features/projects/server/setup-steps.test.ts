import { describe, expect, it } from "vitest";
import { addDatabaseInput } from "~/features/app-databases/app-databases";
import {
  addDomainInput,
  createAppInput,
  deployAppInput,
} from "~/features/apps/apps";
import { createDatabaseInput } from "~/features/databases/databases";
import { createZoneInput, setRecordInput } from "~/features/dns/dns";
import { purchaseDomainInput } from "~/features/domains/domains";
import { createNetworkInput } from "~/features/networks/networks";
import { checkStepOrder, resolveRefs } from "~/features/operations/bundle";
import { setupProjectInput } from "~/features/projects/projects";
import { buildSetupSteps } from "~/features/projects/server/setup-steps";
import { createServerInput } from "~/features/servers/servers";
import { createVolumeInput } from "~/features/volumes/volumes";

const SCHEMAS = {
  "network.create": createNetworkInput,
  "server.create": createServerInput,
  "database.create": createDatabaseInput,
  "volume.create": createVolumeInput,
  "zone.create": createZoneInput,
  "dns_record.set": setRecordInput,
  "app.create": createAppInput,
  "app.add_domain": addDomainInput,
  "app.add_database": addDatabaseInput,
  "app.deploy": deployAppInput,
  "domain.purchase": purchaseDomainInput,
} as const;

const SSH_KEY = "11111111-1111-4111-8111-111111111111";
const NETWORK_ID = "22222222-2222-4222-8222-222222222222";
const SERVER_ID = "33333333-3333-4333-8333-333333333333";
const ZONE_ID = "44444444-4444-4444-8444-444444444444";
const CONNECTION_ID = "55555555-5555-4555-8555-555555555555";
const APP_ID = "66666666-6666-4666-8666-666666666666";

// What earlier steps return, in the shape their operations return it.
const RESULTS = new Map<string, unknown>([
  ["network", { id: NETWORK_ID, name: "default", ipRange: "10.0.0.0/16" }],
  [
    "server",
    { id: SERVER_ID, name: "pilot-shop", ipv4: "203.0.113.7", ipv6: null },
  ],
  ["domain", { id: ZONE_ID, name: "pilot-shop.com", nameservers: [] }],
  ["app", { id: APP_ID, name: "pilot-shop", slug: "pilot-shop" }],
]);

const facts = {
  serverType: "cx23",
  image: "ubuntu-24.04",
  sshKeyIds: [SSH_KEY],
};

function parse(input: unknown) {
  return setupProjectInput.parse(input);
}

describe("project setup steps", () => {
  it("makes only a server by default, with backups and the user's keys", () => {
    const draft = buildSetupSteps(parse({ name: "pilot-shop" }), {
      ...facts,
      network: null,
    });
    expect(draft.steps.map((step) => step.key)).toEqual(["server"]);
    expect(draft.steps[0]?.input).toMatchObject({
      name: "pilot-shop",
      location: "fsn1",
      serverType: "cx23",
      image: "ubuntu-24.04",
      backups: true,
      sshKeyIds: [SSH_KEY],
      appServer: true,
    });
    expect(draft.steps[0]?.input).not.toHaveProperty("firewallIds");
  });

  it("deploys an app from a repo on the new server and serves it on the domain and www", () => {
    const draft = buildSetupSteps(
      parse({
        name: "pilot-shop",
        domain: "pilot-shop.com",
        app: { connectionId: CONNECTION_ID, repo: "acme/shop" },
      }),
      { ...facts, network: null },
    );
    expect(draft.steps.map((step) => step.key)).toEqual([
      "server",
      "app",
      "domain",
      "app_domain",
      "app_www",
    ]);
    expect(checkStepOrder(draft.steps)).toEqual({ ok: true });
    for (const step of draft.steps) {
      const resolved = resolveRefs(step.input, RESULTS);
      if (!resolved.ok) throw new Error(resolved.message);
      const schema = SCHEMAS[step.operation as keyof typeof SCHEMAS];
      expect(schema.safeParse(resolved.value).success, step.key).toBe(true);
    }
    const app = draft.steps[1];
    expect(resolveRefs(app?.input, RESULTS)).toMatchObject({
      value: {
        serverId: SERVER_ID,
        name: "pilot-shop",
        source: { kind: "git", repo: "acme/shop", branch: "main" },
        deployNow: true,
      },
    });
    expect(resolveRefs(draft.steps[4]?.input, RESULTS)).toMatchObject({
      value: { appId: APP_ID, domain: "www.pilot-shop.com" },
    });
  });

  it("buys the domain first and points it at the server without a separate zone step", () => {
    const draft = buildSetupSteps(
      parse({ name: "pilot-shop", domain: "pilot-shop.com", buyDomain: true }),
      { ...facts, network: null },
    );
    expect(draft.steps.map((step) => step.operation)).toEqual([
      "domain.purchase",
      "server.create",
      "dns_record.set",
      "dns_record.set",
    ]);
    expect(draft.steps[0]?.input).toEqual({
      domain: "pilot-shop.com",
      autoRenew: true,
    });
    expect(checkStepOrder(draft.steps)).toEqual({ ok: true });
    for (const step of draft.steps) {
      const resolved = resolveRefs(step.input, RESULTS);
      if (!resolved.ok) throw new Error(resolved.message);
      const schema = SCHEMAS[step.operation as keyof typeof SCHEMAS];
      expect(schema.safeParse(resolved.value).success, step.key).toBe(true);
    }
  });

  it("orders every step so references point backwards and inputs parse once resolved", () => {
    const draft = buildSetupSteps(
      parse({
        name: "pilot-shop",
        location: "hel1",
        database: true,
        domain: "Pilot-Shop.com",
        storageGb: 50,
      }),
      {
        ...facts,
        network: {
          kind: "new",
          name: "default",
          ipRange: "10.0.0.0/16",
          zone: "eu-central",
        },
      },
    );
    expect(draft.steps.map((step) => step.key)).toEqual([
      "network",
      "server",
      "database",
      "storage",
      "domain",
      "domain_ip",
      "domain_www",
    ]);
    expect(checkStepOrder(draft.steps)).toEqual({ ok: true });

    for (const step of draft.steps) {
      const resolved = resolveRefs(step.input, RESULTS);
      if (!resolved.ok) throw new Error(resolved.message);
      const schema = SCHEMAS[step.operation as keyof typeof SCHEMAS];
      expect(schema.safeParse(resolved.value).success, step.key).toBe(true);
      if (step.placeholder?.input) {
        expect(
          schema.safeParse(step.placeholder.input).success,
          `${step.key} stand-in`,
        ).toBe(true);
      }
    }

    const byKey = new Map(draft.steps.map((step) => [step.key, step]));
    expect(resolveRefs(byKey.get("domain_ip")?.input, RESULTS)).toMatchObject({
      value: { zoneId: ZONE_ID, name: "@", type: "A", values: ["203.0.113.7"] },
    });
    expect(byKey.get("domain")?.input).toEqual({ name: "pilot-shop.com" });
    expect(byKey.get("database")?.input).toMatchObject({
      name: "pilot-shop-db",
      networkId: { $ref: "network.result.id" },
    });
    expect(byKey.get("storage")?.input).toMatchObject({
      name: "pilot-shop-data",
      sizeGb: 50,
      serverId: { $ref: "server.result.id" },
    });
  });

  it("joins an existing network without a network step", () => {
    const draft = buildSetupSteps(parse({ name: "shop", database: true }), {
      ...facts,
      network: { kind: "existing", id: NETWORK_ID, name: "default" },
    });
    expect(draft.steps.map((step) => step.key)).toEqual(["server", "database"]);
    expect(draft.steps[0]?.input).toMatchObject({ networkId: NETWORK_ID });
    expect(draft.steps[0]?.placeholder).toBeUndefined();
    expect(draft.steps[1]?.input).toMatchObject({ networkId: NETWORK_ID });
  });

  it("puts a shared database between the app and its first deploy, without a network", () => {
    const draft = buildSetupSteps(
      parse({
        name: "pilot-shop",
        database: "shared",
        domain: "pilot-shop.com",
        app: { connectionId: CONNECTION_ID, repo: "acme/shop" },
      }),
      { ...facts, network: null },
    );
    expect(draft.steps.map((step) => step.key)).toEqual([
      "server",
      "app",
      "app_database",
      "deploy",
      "domain",
      "app_domain",
      "app_www",
    ]);
    expect(checkStepOrder(draft.steps)).toEqual({ ok: true });
    const byKey = new Map(draft.steps.map((step) => [step.key, step]));
    expect(byKey.get("server")?.input).not.toHaveProperty("networkId");
    // The deploy waits for DATABASE_URL: the app step does not deploy on its own.
    expect(byKey.get("app")?.input).toMatchObject({ deployNow: false });
    expect(byKey.get("app_database")).toMatchObject({
      operation: "app.add_database",
      input: { appId: { $ref: "app.result.id" } },
    });
    expect(byKey.get("deploy")).toMatchObject({
      operation: "app.deploy",
      input: { appId: { $ref: "app.result.id" } },
    });
    for (const step of draft.steps) {
      const resolved = resolveRefs(step.input, RESULTS);
      if (!resolved.ok) throw new Error(resolved.message);
      const schema = SCHEMAS[step.operation as keyof typeof SCHEMAS];
      expect(schema.safeParse(resolved.value).success, step.key).toBe(true);
    }
    // Placeholders without a stand-in input must be free and safe: no input, plain lines.
    expect(byKey.get("app_database")?.placeholder?.input).toBeUndefined();
    expect(byKey.get("app_database")?.placeholder?.effects.join(" ")).toMatch(
      /DATABASE_URL/,
    );
  });

  it("keeps the old boolean: true is a dedicated database, false none", () => {
    expect(parse({ name: "shop", database: true }).database).toBe("dedicated");
    expect(parse({ name: "shop", database: false }).database).toBe("none");
    expect(parse({ name: "shop" }).database).toBe("none");
    expect(parse({ name: "shop", database: "shared" }).database).toBe("shared");
    expect(
      setupProjectInput.safeParse({ name: "shop", database: "yes" }).success,
    ).toBe(false);
    // Stored inputs are parsed again before execute.
    expect(parse(parse({ name: "shop", database: true })).database).toBe(
      "dedicated",
    );
  });

  it("deploys at once when the database is dedicated", () => {
    const draft = buildSetupSteps(
      parse({
        name: "shop",
        database: "dedicated",
        app: { connectionId: CONNECTION_ID, repo: "acme/shop" },
      }),
      {
        ...facts,
        network: { kind: "existing", id: NETWORK_ID, name: "default" },
      },
    );
    expect(draft.steps.map((step) => step.key)).toEqual([
      "server",
      "database",
      "app",
    ]);
    expect(draft.steps[2]?.input).toMatchObject({ deployNow: true });
  });
});
