import { describe, expect, it } from "vitest";
import { launchOutcome } from "~/features/projects/launch-outcome";

describe("launch outcome", () => {
  it("reads what each finished step made", () => {
    const outcome = launchOutcome([
      {
        key: "server",
        status: "done",
        result: { id: "s1", name: "shop", ipv4: "203.0.113.7", ipv6: null },
      },
      {
        key: "database",
        status: "done",
        result: {
          id: "d1",
          name: "shop-db",
          host: "10.0.0.3",
          port: 5432,
          database: "app",
          user: "app_admin",
          revealId: "r1",
        },
      },
      {
        key: "domain",
        status: "done",
        result: {
          id: "z1",
          name: "shop.com",
          nameservers: ["a.ns", 7, "b.ns"],
        },
      },
      {
        key: "app",
        status: "done",
        result: {
          id: "a1",
          name: "shop",
          deployment: { deploymentId: "dep1", number: 1, status: "queued" },
        },
      },
    ]);
    expect(outcome.server).toEqual({
      id: "s1",
      name: "shop",
      ipv4: "203.0.113.7",
      ssh: "ssh root@203.0.113.7",
    });
    expect(outcome.database?.url).toBe(
      "postgres://app_admin@10.0.0.3:5432/app",
    );
    expect(outcome.domain?.nameservers).toEqual(["a.ns", "b.ns"]);
    expect(outcome.storage).toBeNull();
    expect(outcome.app).toEqual({
      id: "a1",
      name: "shop",
      deploymentId: "dep1",
    });
  });

  it("ignores steps that did not finish and results of the wrong shape", () => {
    const outcome = launchOutcome([
      { key: "server", status: "failed", result: { id: "s1" } },
      { key: "database", status: "done", result: "nope" },
    ]);
    expect(outcome).toEqual({
      server: null,
      database: null,
      sharedDatabase: null,
      domain: null,
      storage: null,
      app: null,
    });
  });

  it("takes the first deploy from its own step when the database is shared", () => {
    const outcome = launchOutcome([
      {
        key: "app",
        status: "done",
        result: { id: "a1", name: "shop", deployment: null },
      },
      {
        key: "app_database",
        status: "done",
        result: { databaseId: "db1", database: "shop", host: "orbit-postgres" },
      },
      {
        key: "deploy",
        status: "done",
        result: { appId: "a1", deploymentId: "dep2", number: 1 },
      },
    ]);
    expect(outcome.app).toEqual({
      id: "a1",
      name: "shop",
      deploymentId: "dep2",
    });
    expect(outcome.sharedDatabase).toEqual({
      name: "shop",
      host: "orbit-postgres",
    });
    expect(outcome.database).toBeNull();
  });
});
