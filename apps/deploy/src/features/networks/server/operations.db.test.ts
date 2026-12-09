import { describe, expect, it } from "vitest";
import { useNetworkingTestWorkspace } from "~/features/networks/server/networking-test-workspace";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("network operations (database)", () => {
  const t = useNetworkingTestWorkspace(databaseUrl);

  it("creates a network, adds a subnet, attaches and detaches a server, and deletes it", async () => {
    const { db, cloud, operations, deps } = t.get();
    const member = await t.createMember();
    const created = await t.runOk(member, "network.create", {
      name: "backend",
      ipRange: "10.0.0.0/16",
      networkZone: "eu-central",
    });
    expect(created.decision).toEqual({ outcome: "auto" });
    expect(created.plan.effects).toEqual([
      'Create private network "backend" with range 10.0.0.0/16',
      "Add subnet 10.0.0.0/24 in eu-central",
    ]);
    const tag = cloud.workspaceTag(member.workspace.id);
    const hetzner = t.state.fake.state.networks.find(
      (entry) => entry.name === `${tag}-backend`,
    );
    expect(hetzner?.labels).toMatchObject({
      "dokkr.workspace": member.workspace.id,
    });
    const [network] = await cloud.listResources(
      db,
      member.workspace.id,
      "network",
    );
    if (!network) throw new Error("No network row.");

    await t.runOk(member, "network.addSubnet", {
      networkId: network.id,
      networkZone: "us-east",
      ipRange: "10.0.8.0/24",
    });
    const withSubnet = await cloud.getResource(
      db,
      member.workspace.id,
      "network",
      network.id,
    );
    expect(withSubnet?.data.subnets.map((subnet) => subnet.ipRange)).toEqual([
      "10.0.0.0/24",
      "10.0.8.0/24",
    ]);

    await expect(
      t.run(member, "network.addSubnet", {
        networkId: network.id,
        networkZone: "eu-central",
        ipRange: "10.0.0.128/25",
      }),
    ).rejects.toThrow(/overlaps the subnet 10.0.0.0\/24/);

    const server = await t.createServer(member, "web-1");
    const attached = await t.runOk(member, "network.attachServer", {
      networkId: network.id,
      serverId: server.id,
      ip: "10.0.0.7",
    });
    expect(attached.result).toEqual({
      id: network.id,
      serverId: server.id,
      privateIp: "10.0.0.7",
    });
    const mirroredServer = await cloud.getResource(
      db,
      member.workspace.id,
      "server",
      server.id,
    );
    expect(mirroredServer?.data.privateNetworks).toEqual([
      { networkId: Number(network.hetznerId), ip: "10.0.0.7" },
    ]);
    const mirroredNetwork = await cloud.getResource(
      db,
      member.workspace.id,
      "network",
      network.id,
    );
    expect(mirroredNetwork?.data.serverIds).toEqual([Number(server.hetznerId)]);

    await expect(
      t.run(member, "network.delete", { networkId: network.id }),
    ).rejects.toThrow(/still has servers attached: "web-1". Detach them first/);
    await expect(
      t.run(member, "network.deleteSubnet", {
        networkId: network.id,
        ipRange: "10.0.0.0/24",
      }),
    ).rejects.toThrow(/Detach "web-1" from the subnet first/);

    const detachPlan = await operations.planOperation(
      db,
      {
        workspace: member.workspace,
        actor: member.actor,
        operation: "network.detachServer",
        input: { networkId: network.id, serverId: server.id },
      },
      deps,
    );
    if (!detachPlan.ok) throw new Error(detachPlan.message);
    expect(detachPlan.plan.destructive).toBe(true);
    expect(detachPlan.decision).toEqual({ outcome: "confirm" });
    await operations.rejectPlan(db, {
      planId: detachPlan.plan.id,
      workspace: member.workspace,
      user: member.user,
    });
    await t.runOk(member, "network.detachServer", {
      networkId: network.id,
      serverId: server.id,
    });
    expect(
      (await cloud.getResource(db, member.workspace.id, "server", server.id))
        ?.data.privateNetworks,
    ).toEqual([]);

    await t.runOk(member, "network.rename", {
      networkId: network.id,
      name: "core",
    });
    expect(
      t.state.fake.state.networks.find(
        (entry) => entry.id === Number(network.hetznerId),
      )?.name,
    ).toBe(`${tag}-core`);
    const deleted = await t.runOk(member, "network.delete", {
      networkId: network.id,
    });
    expect(deleted.plan.destructive).toBe(true);
    expect(
      t.state.fake.state.networks.some(
        (entry) => entry.id === Number(network.hetznerId),
      ),
    ).toBe(false);
    expect(
      await cloud.getResource(db, member.workspace.id, "network", network.id),
    ).toBeNull();
  });

  it("refuses a server outside the network's zones", async () => {
    const { db, cloud } = t.get();
    const member = await t.createMember();
    await t.runOk(member, "network.create", {
      name: "eu",
      ipRange: "172.16.0.0/16",
      networkZone: "eu-central",
    });
    const [network] = await cloud.listResources(
      db,
      member.workspace.id,
      "network",
    );
    if (!network) throw new Error("No network row.");
    const server = await t.createServer(member, "us-1", { location: "ash" });
    await expect(
      t.run(member, "network.attachServer", {
        networkId: network.id,
        serverId: server.id,
      }),
    ).rejects.toThrow(/Add a subnet in us-east first/);
  });

  it("returns NOT_FOUND for another workspace's network or server", async () => {
    const { db, cloud } = t.get();
    const owner = await t.createMember();
    const other = await t.createMember();
    await t.runOk(owner, "network.create", {
      name: "private",
      ipRange: "192.168.0.0/24",
      networkZone: "eu-central",
    });
    const [network] = await cloud.listResources(
      db,
      owner.workspace.id,
      "network",
    );
    if (!network) throw new Error("No network row.");
    const foreignServer = await t.createServer(other, "intruder");
    await expect(
      t.run(owner, "network.attachServer", {
        networkId: network.id,
        serverId: foreignServer.id,
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Server not found.",
    });
    const otherServer = await t.createServer(other, "visitor");
    await expect(
      t.run(other, "network.attachServer", {
        networkId: network.id,
        serverId: otherServer.id,
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Network not found.",
    });
    await expect(
      t.run(other, "network.delete", { networkId: network.id }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("scopes the MCP read tools to the workspace", async () => {
    const { db, cloud, deps } = t.get();
    const { listNetworksTool, getNetworkTool } =
      await import("~/features/networks/server/mcp-tools");
    const owner = await t.createMember();
    const other = await t.createMember();
    await t.runOk(owner, "network.create", {
      name: "mcp-net",
      ipRange: "10.20.0.0/16",
      networkZone: "eu-central",
    });
    const [network] = await cloud.listResources(
      db,
      owner.workspace.id,
      "network",
    );
    if (!network) throw new Error("No network row.");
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
      operations: deps,
    });
    const listed = await listNetworksTool.run(ctx(owner), {});
    expect(listed.data).toMatchObject([
      { id: network.id, name: "mcp-net", ipRange: "10.20.0.0/16" },
    ]);
    expect((await listNetworksTool.run(ctx(other), {})).data).toEqual([]);
    expect(
      await getNetworkTool.run(ctx(other), { networkId: network.id }),
    ).toMatchObject({
      isError: true,
    });
  });
});
