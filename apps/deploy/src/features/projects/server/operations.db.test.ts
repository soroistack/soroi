import type { OperationsDeps } from "~/features/operations/server/service";
import { beforeAll, describe, expect, it } from "vitest";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("project setup bundle (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);
  let deps: OperationsDeps | null = null;

  beforeAll(async () => {
    const { cloudDeps, deps: edgeDeps } = t.get();
    const { createRegistry } =
      await import("~/features/operations/server/registry");
    const { createServerCatalog } =
      await import("~/features/servers/server/catalog");
    const { createServerOperations } =
      await import("~/features/servers/server/operations");
    const { createVolumeOperations } =
      await import("~/features/volumes/server/operations");
    const { createDnsOperations } =
      await import("~/features/dns/server/operations");
    const { createProjectOperations } =
      await import("~/features/projects/server/operations");
    const serverDeps = {
      ...cloudDeps,
      catalog: createServerCatalog({ providers: cloudDeps.providers }),
    };
    deps = {
      registry: createRegistry([
        ...Object.values(createServerOperations(serverDeps)),
        ...Object.values(createVolumeOperations(serverDeps)),
        ...Object.values(createDnsOperations(serverDeps)),
        createProjectOperations(serverDeps).setup,
      ]),
      guards: edgeDeps.guards,
    };
  });

  async function memberWithKey() {
    const { db, cloud, provider } = t.get();
    const member = await t.createMember();
    const key = await provider.createSshKey({
      name: `key-${member.user.id}`,
      publicKey: `ssh-ed25519 AAAA${member.user.id}`,
    });
    await cloud.recordResource(db, {
      workspaceId: member.workspace.id,
      projectId: t.state.projectId,
      kind: "ssh_key",
      data: key,
      name: "laptop",
    });
    return member;
  }

  it("sets up a server, an extra disk and a domain with one approval", async () => {
    const { db, operations, cloud } = t.get();
    if (!deps) throw new Error("No deps.");
    const member = await memberWithKey();
    const domain = `pilot-${Date.now().toString(36)}.com`;

    const planned = await operations.planOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "project.setup",
        input: { name: "pilot-shop", storageGb: 20, domain },
      },
      deps,
    );
    if (!planned.ok) throw new Error(planned.message);
    const { plan } = planned;
    expect(planned.decision).toEqual({ outcome: "confirm" });
    expect(plan.steps?.map((step) => step.operation)).toEqual([
      "server.create",
      "volume.create",
      "zone.create",
      "dns_record.set",
      "dns_record.set",
    ]);
    const server = plan.steps?.[0];
    const disk = plan.steps?.[1];
    if (!server || !disk) throw new Error("Missing steps.");
    expect(server.effects.join("\n")).toMatch(/Turn on daily backups/);
    expect(server.effects.join("\n")).toMatch(/Install ubuntu 24.04/);
    expect(disk.effects.at(-1)).toBe(
      'Attach it to server "pilot-shop" and mount it under /mnt',
    );
    expect(plan.effects).toContain(
      `Point ${domain} to the new server's IPv4 address`,
    );
    expect(server.cost.monthlyCents).toBeGreaterThan(0);
    expect(plan.cost.monthlyCents).toBe(
      server.cost.monthlyCents + disk.cost.monthlyCents,
    );

    const approved = await operations.approvePlan(db, {
      planId: plan.id,
      workspace: member.workspace,
      user: member.user,
    });
    expect(approved.ok).toBe(true);
    const executed = await operations.executePlan(
      db,
      { planId: plan.id, workspace: member.workspace, actor: member.actor },
      deps,
    );
    if (!executed.ok) throw new Error(executed.message);

    const servers = await cloud.listResources(
      db,
      member.workspace.id,
      "server",
    );
    const volumes = await cloud.listResources(
      db,
      member.workspace.id,
      "volume",
    );
    const created = servers.find((row) => row.name === "pilot-shop");
    if (!created) throw new Error("No server.");
    expect(created.data.backupWindow).not.toBeNull();
    expect(volumes.map((row) => row.name)).toEqual(["pilot-shop-data"]);

    const { readZoneRecordSets } =
      await import("~/features/dns/server/service");
    const zones = await cloud.listResources(db, member.workspace.id, "zone");
    const zone = zones.find((row) => row.name === domain);
    if (!zone) throw new Error("No zone.");
    const sets = (await readZoneRecordSets(db, zone.id)) ?? [];
    expect(
      sets.find((set) => set.name === "@" && set.type === "A"),
    ).toMatchObject({
      records: [{ value: created.data.ipv4 }],
    });
    expect(sets.find((set) => set.name === "www")?.records).toEqual([
      { value: `${domain}.` },
    ]);

    // Each step opened its own billing.
    const usage = await t.usageOf(member.workspace.id);
    const kinds = usage.map((row) => row.kind);
    expect(kinds).toContain("server");
    expect(kinds).toContain("server_backup");
    expect(kinds).toContain("volume");
  });

  it("refuses to plan without an SSH key", async () => {
    const { db, operations } = t.get();
    if (!deps) throw new Error("No deps.");
    const member = await t.createMember();
    await expect(
      operations.planOperation(
        db,
        {
          workspace: member.workspace,
          actor: member.actor,
          operation: "project.setup",
          input: { name: "no-key" },
        },
        deps,
      ),
    ).rejects.toThrow(/Add an SSH key first/);
  });
});
