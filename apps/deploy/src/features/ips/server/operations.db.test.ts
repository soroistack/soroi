import { describe, expect, it } from "vitest";
import { useNetworkingTestWorkspace } from "~/features/networks/server/networking-test-workspace";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("IP operations (database)", () => {
  const t = useNetworkingTestWorkspace(databaseUrl);

  async function openUsage(workspaceId: string) {
    const { db, UsageInterval, drizzle } = t.get();
    return db
      .select()
      .from(UsageInterval)
      .where(drizzle.eq(UsageInterval.workspaceId, workspaceId));
  }

  it("prices a primary IPv4 plan from the quote and counts it against the quota", async () => {
    const { db, billing, pricing, ops } = t.get();
    const member = await t.createMember();
    const draft = await ops.ip.createPrimary.plan(
      { db, workspace: member.workspace, actor: member.actor },
      { name: "edge", type: "ipv4", location: "fsn1", autoDelete: false },
    );
    const quote = await billing.quotePrimaryIp(
      { type: "ipv4", location: "fsn1" },
      pricing,
    );
    expect(draft).toMatchObject({
      paid: true,
      destructive: false,
      quota: { primaryIpv4: 1 },
      cost: {
        lines: [
          {
            label: "Primary IPv4 in Falkenstein",
            monthlyCents: quote.monthlyCents,
          },
        ],
        monthlyCents: quote.monthlyCents,
      },
    });
    expect(quote.monthlyCents).toBeGreaterThan(0);
    const v6 = await ops.ip.createPrimary.plan(
      { db, workspace: member.workspace, actor: member.actor },
      { name: "edge6", type: "ipv6", location: "fsn1", autoDelete: false },
    );
    expect(v6.quota).toBeUndefined();
  });

  it("creates, assigns, sets reverse DNS, unassigns and deletes a primary IP with usage", async () => {
    const { db, cloud } = t.get();
    const member = await t.createMember();
    const created = await t.runOk(member, "primary_ip.create", {
      name: "edge",
      type: "ipv4",
      location: "fsn1",
    });
    expect(created.decision).toEqual({ outcome: "confirm" });
    const [ip] = await cloud.listResources(
      db,
      member.workspace.id,
      "primary_ip",
    );
    if (!ip) throw new Error("No primary IP row.");
    const ref = `${t.state.projectId}:primary_ip:${ip.hetznerId}`;
    expect(await openUsage(member.workspace.id)).toMatchObject([
      { resourceRef: ref, kind: "primary_ipv4", endedAt: null },
    ]);

    const running = await t.createServer(member, "web-1", { location: "fsn1" });
    await expect(
      t.run(member, "primary_ip.assign", {
        primaryIpId: ip.id,
        serverId: running.id,
      }),
    ).rejects.toThrow(/already has the primary IPv4/);

    const bare = await t.createServer(member, "bare", { off: true });
    const ownV4 = t.state.fake.state.primaryIps.find(
      (entry) =>
        entry.assignee_id === Number(bare.hetznerId) && entry.type === "ipv4",
    );
    if (!ownV4) throw new Error("No IPv4 on the bare server.");
    await t.get().provider.unassignPrimaryIp(ownV4.id);
    const refreshed = await t.get().provider.getServer(Number(bare.hetznerId));
    if (!refreshed) throw new Error("No bare server.");
    await cloud.updateResourceData(db, {
      id: bare.id,
      kind: "server",
      data: refreshed,
    });

    await t.runOk(member, "primary_ip.assign", {
      primaryIpId: ip.id,
      serverId: bare.id,
    });
    expect(
      (await cloud.getResource(db, member.workspace.id, "server", bare.id))
        ?.data.ipv4,
    ).toBe(ip.data.ip);
    expect(
      (await cloud.getResource(db, member.workspace.id, "primary_ip", ip.id))
        ?.data.assignee,
    ).toEqual({ type: "server", id: Number(bare.hetznerId) });

    await t.runOk(member, "primary_ip.setReverseDns", {
      primaryIpId: ip.id,
      dnsPtr: "edge.example.com",
    });
    const { listIps } = await import("~/features/ips/server/service");
    const listed = await listIps(db, member.workspace.id);
    expect(listed.primary).toContainEqual(
      expect.objectContaining({
        id: ip.id,
        reverseDns: "edge.example.com",
        server: { id: bare.id, name: "bare", status: "off" },
      }),
    );

    const unassigned = await t.runOk(member, "primary_ip.unassign", {
      primaryIpId: ip.id,
    });
    expect(unassigned.plan.destructive).toBe(true);
    expect(
      (await cloud.getResource(db, member.workspace.id, "server", bare.id))
        ?.data.ipv4,
    ).toBeNull();

    const deleted = await t.runOk(member, "primary_ip.delete", {
      primaryIpId: ip.id,
    });
    expect(deleted.plan.destructive).toBe(true);
    expect(
      await cloud.getResource(db, member.workspace.id, "primary_ip", ip.id),
    ).toBeNull();
    const [usage] = (await openUsage(member.workspace.id)).filter(
      (row) => row.resourceRef === ref,
    );
    expect(usage?.endedAt).not.toBeNull();
  });

  it("blocks a third primary IPv4 on the starter quota", async () => {
    const member = await t.createMember();
    for (const name of ["a", "b"]) {
      await t.runOk(member, "primary_ip.create", {
        name,
        type: "ipv4",
        location: "nbg1",
      });
    }
    const third = await t.run(member, "primary_ip.create", {
      name: "c",
      type: "ipv4",
      location: "nbg1",
    });
    expect(third.planned.plan.checks.quota).toMatchObject({ ok: false });
    expect(third.planned.decision.outcome).toBe("reject");
  });

  it("creates, moves within the zone, unassigns and deletes a floating IP with usage", async () => {
    const { db, cloud } = t.get();
    const member = await t.createMember();
    const created = await t.runOk(member, "floating_ip.create", {
      name: "vip",
      type: "ipv4",
      homeLocation: "fsn1",
    });
    expect(created.plan.paid).toBe(true);
    expect(created.plan.cost.lines[0]?.label).toBe(
      "Floating IPv4 in Falkenstein",
    );
    const [ip] = await cloud.listResources(
      db,
      member.workspace.id,
      "floating_ip",
    );
    if (!ip) throw new Error("No floating IP row.");
    const ref = `${t.state.projectId}:floating_ip:${ip.hetznerId}`;
    expect(await openUsage(member.workspace.id)).toMatchObject([
      { resourceRef: ref, kind: "floating_ip", endedAt: null },
    ]);

    const first = await t.createServer(member, "a", { location: "fsn1" });
    const second = await t.createServer(member, "b", { location: "nbg1" });
    const far = await t.createServer(member, "far", { location: "ash" });
    const assigned = await t.runOk(member, "floating_ip.assign", {
      floatingIpId: ip.id,
      serverId: first.id,
    });
    expect(assigned.plan.destructive).toBe(false);
    const moved = await t.runOk(member, "floating_ip.assign", {
      floatingIpId: ip.id,
      serverId: second.id,
    });
    expect(moved.plan.destructive).toBe(true);
    expect(moved.plan.effects[0]).toContain('from server "a" to server "b"');
    expect(
      (await cloud.getResource(db, member.workspace.id, "floating_ip", ip.id))
        ?.data.serverId,
    ).toBe(Number(second.hetznerId));
    await expect(
      t.run(member, "floating_ip.assign", {
        floatingIpId: ip.id,
        serverId: far.id,
      }),
    ).rejects.toThrow(/Pick a server in eu-central/);

    await t.runOk(member, "floating_ip.setReverseDns", {
      floatingIpId: ip.id,
      dnsPtr: "vip.example.com",
    });
    await t.runOk(member, "floating_ip.unassign", { floatingIpId: ip.id });
    await t.runOk(member, "floating_ip.delete", { floatingIpId: ip.id });
    expect(
      t.state.fake.state.floatingIps.some(
        (entry) => entry.id === Number(ip.hetznerId),
      ),
    ).toBe(false);
    const [usage] = (await openUsage(member.workspace.id)).filter(
      (row) => row.resourceRef === ref,
    );
    expect(usage?.endedAt).not.toBeNull();
  });

  it("returns NOT_FOUND across workspaces and scopes list_ips", async () => {
    const { db, cloud } = t.get();
    const owner = await t.createMember();
    const other = await t.createMember();
    await t.runOk(owner, "floating_ip.create", {
      name: "mine",
      type: "ipv6",
      homeLocation: "fsn1",
    });
    const [ip] = await cloud.listResources(
      db,
      owner.workspace.id,
      "floating_ip",
    );
    if (!ip) throw new Error("No floating IP row.");
    const foreign = await t.createServer(other, "foreign");
    await expect(
      t.run(owner, "floating_ip.assign", {
        floatingIpId: ip.id,
        serverId: foreign.id,
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Server not found.",
    });
    await expect(
      t.run(other, "floating_ip.delete", { floatingIpId: ip.id }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Floating IP not found.",
    });

    const { listIpsTool } = await import("~/features/ips/server/mcp-tools");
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
    expect((await listIpsTool.run(ctx(owner), {})).data).toMatchObject({
      floating: [{ id: ip.id, type: "ipv6" }],
    });
    expect((await listIpsTool.run(ctx(other), {})).data).toMatchObject({
      primary: [],
      floating: [],
    });
  });
});
