import { describe, expect, it } from "vitest";
import { useNetworkingTestWorkspace } from "~/features/networks/server/networking-test-workspace";

const databaseUrl = process.env.TEST_DATABASE_URL;
const ANY = ["0.0.0.0/0", "::/0"];
const SSH = {
  direction: "in",
  protocol: "tcp",
  port: "22",
  ips: ANY,
  description: "SSH",
};

describe.skipIf(!databaseUrl)("firewall operations (database)", () => {
  const t = useNetworkingTestWorkspace(databaseUrl);

  it("creates a firewall, applies it, replaces its rules, removes it and deletes it", async () => {
    const { db, cloud } = t.get();
    const member = await t.createMember();
    const created = await t.runOk(member, "firewall.create", {
      name: "web",
      rules: [SSH],
    });
    expect(created.decision).toEqual({ outcome: "auto" });
    expect(created.plan.effects).toEqual([
      'Create firewall "web"',
      "Allow inbound TCP 22 from anywhere",
      "All outbound traffic is allowed, except mail ports 25 and 465",
    ]);
    const [firewall] = await cloud.listResources(
      db,
      member.workspace.id,
      "firewall",
    );
    if (!firewall) throw new Error("No firewall row.");
    expect(firewall.data.rules).toEqual([
      {
        direction: "in",
        protocol: "tcp",
        port: "22",
        sourceIps: ANY,
        destinationIps: [],
        description: "SSH",
      },
    ]);

    const server = await t.createServer(member, "web-1");
    const applied = await t.runOk(member, "firewall.apply", {
      firewallId: firewall.id,
      serverIds: [server.id],
    });
    expect(applied.plan.effects).toContain(
      "Soroi Deploy egress guard: outbound mail ports 25/465 blocked",
    );
    expect(
      (
        await cloud.getResource(
          db,
          member.workspace.id,
          "firewall",
          firewall.id,
        )
      )?.data.appliedTo,
    ).toEqual([{ type: "server", serverId: Number(server.hetznerId) }]);
    expect(
      (await cloud.getResource(db, member.workspace.id, "server", server.id))
        ?.data.firewallIds,
    ).toEqual([Number(firewall.hetznerId)]);

    // Replacing the rules of a firewall in use needs a confirm, because it can cut off access.
    const replaced = await t.runOk(member, "firewall.setRules", {
      firewallId: firewall.id,
      rules: [{ direction: "in", protocol: "icmp", ips: ANY }],
    });
    expect(replaced.decision).toEqual({ outcome: "confirm" });
    expect(replaced.plan.destructive).toBe(true);
    expect(
      (
        await cloud.getResource(
          db,
          member.workspace.id,
          "firewall",
          firewall.id,
        )
      )?.data.rules,
    ).toMatchObject([{ protocol: "icmp", port: null }]);

    const removed = await t.runOk(member, "firewall.remove", {
      firewallId: firewall.id,
      serverIds: [server.id],
    });
    expect(removed.plan.destructive).toBe(true);
    expect(
      (await cloud.getResource(db, member.workspace.id, "server", server.id))
        ?.data.firewallIds,
    ).toEqual([]);

    await t.runOk(member, "firewall.rename", {
      firewallId: firewall.id,
      name: "edge",
    });
    await t.runOk(member, "firewall.apply", {
      firewallId: firewall.id,
      serverIds: [server.id],
    });
    const deleted = await t.runOk(member, "firewall.delete", {
      firewallId: firewall.id,
    });
    expect(deleted.plan.effects[0]).toBe('Remove firewall "edge" from "web-1"');
    expect(
      t.state.fake.state.firewalls.some(
        (entry) => entry.id === Number(firewall.hetznerId),
      ),
    ).toBe(false);
    expect(
      await cloud.getResource(db, member.workspace.id, "firewall", firewall.id),
    ).toBeNull();
    expect(
      (await cloud.getResource(db, member.workspace.id, "server", server.id))
        ?.data.firewallIds,
    ).toEqual([]);
  });

  it.each([
    ["25", 25],
    ["465", 465],
    ["1-1000", 25],
    ["any", 25],
  ])(
    "refuses outbound TCP %s on create and on setRules",
    async (port, blocked) => {
      const { db, cloud } = t.get();
      const member = await t.createMember();
      const rule = { direction: "out", protocol: "tcp", port, ips: ANY };
      await expect(
        t.run(member, "firewall.create", { name: "mail", rules: [SSH, rule] }),
      ).rejects.toThrow(
        `Outbound TCP port ${blocked} is blocked on Soroi Deploy`,
      );
      await t.runOk(member, "firewall.create", { name: "ok", rules: [SSH] });
      const [firewall] = await cloud.listResources(
        db,
        member.workspace.id,
        "firewall",
      );
      if (!firewall) throw new Error("No firewall row.");
      await expect(
        t.run(member, "firewall.setRules", {
          firewallId: firewall.id,
          rules: [rule],
        }),
      ).rejects.toThrow(
        `Outbound TCP port ${blocked} is blocked on Soroi Deploy`,
      );
    },
  );

  it("keeps the Soroi Deploy system firewall invisible and unchangeable", async () => {
    const { db, cloud, CloudResource, drizzle } = t.get();
    const member = await t.createMember();
    const system = await cloud.ensureSystemFirewall(db, t.state.projectId, {
      providers: (
        await import("~/features/cloud-resources/server/fake-project-providers")
      ).fakeProjectProviders(new Map([[t.state.projectId, t.state.fake]])),
    });
    const [row] = await db
      .select({ workspaceId: CloudResource.workspaceId })
      .from(CloudResource)
      .where(drizzle.eq(CloudResource.id, system.resourceId));
    expect(row?.workspaceId).toBeNull();

    const { listFirewalls } =
      await import("~/features/firewalls/server/service");
    expect(await listFirewalls(db, member.workspace.id)).toEqual([]);
    const server = await t.createServer(member, "guarded");
    for (const [operation, input] of [
      ["firewall.setRules", { firewallId: system.resourceId, rules: [] }],
      [
        "firewall.remove",
        { firewallId: system.resourceId, serverIds: [server.id] },
      ],
      ["firewall.rename", { firewallId: system.resourceId, name: "mine" }],
      ["firewall.delete", { firewallId: system.resourceId }],
    ] as const) {
      await expect(t.run(member, operation, input)).rejects.toMatchObject({
        code: "NOT_FOUND",
        message: "Firewall not found.",
      });
    }
    expect(
      t.state.fake.state.firewalls.some(
        (entry) => entry.id === system.firewallId,
      ),
    ).toBe(true);
  });

  it("returns NOT_FOUND for another workspace's firewall or server", async () => {
    const { db, cloud } = t.get();
    const owner = await t.createMember();
    const other = await t.createMember();
    await t.runOk(owner, "firewall.create", { name: "mine", rules: [SSH] });
    const [firewall] = await cloud.listResources(
      db,
      owner.workspace.id,
      "firewall",
    );
    if (!firewall) throw new Error("No firewall row.");
    const foreign = await t.createServer(other, "foreign");
    await expect(
      t.run(owner, "firewall.apply", {
        firewallId: firewall.id,
        serverIds: [foreign.id],
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Server not found.",
    });
    await expect(
      t.run(other, "firewall.apply", {
        firewallId: firewall.id,
        serverIds: [foreign.id],
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Firewall not found.",
    });

    const { listFirewallsTool, getFirewallTool } =
      await import("~/features/firewalls/server/mcp-tools");
    const ctx = (member: typeof owner) => ({
      db,
      workspace: member.workspace,
      actor: {
        type: "mcp" as const,
        userId: member.user.id,
        tokenId: "grant",
        scope: "read" as const,
        spendCapCents: 0,
      },
      baseUrl: "http://localhost:3000",
      operations: t.get().deps,
    });
    expect((await listFirewallsTool.run(ctx(owner), {})).data).toMatchObject({
      firewalls: [{ id: firewall.id, name: "mine" }],
    });
    expect((await listFirewallsTool.run(ctx(other), {})).data).toMatchObject({
      firewalls: [],
    });
    expect(
      await getFirewallTool.run(ctx(other), { firewallId: firewall.id }),
    ).toMatchObject({
      isError: true,
    });
  });
});
