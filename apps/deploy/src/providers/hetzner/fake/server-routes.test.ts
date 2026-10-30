import { describe, expect, it } from "vitest";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

function setup() {
  const clock = createManualClock();
  const fake = createFakeHetzner({
    seed: false,
    clock,
    actionDurationMs: 2000,
  });
  const provider = createHetznerProvider(
    createHetznerClient({
      token: "test-token",
      baseUrl: "http://hetzner.test/v1",
      fetch: fake.fetch,
    }),
  );
  return { clock, fake, provider };
}

async function linkedServer({ provider, clock }: ReturnType<typeof setup>) {
  const network = await provider.createNetwork({
    name: "app-net",
    ipRange: "10.0.0.0/16",
    subnets: [{ ipRange: "10.0.0.0/24", networkZone: "eu-central" }],
  });
  const firewall = await provider.createFirewall({
    name: "web",
    rules: [],
  });
  const volume = await provider.createVolume({
    name: "data",
    sizeGb: 10,
    location: "fsn1",
  });
  await clock.runUntil(provider.waitForAction(volume.action.id, { clock }));
  const group = await provider.createPlacementGroup({ name: "spread" });
  const created = await provider.createServer({
    name: "web-1",
    serverType: "cx23",
    image: "ubuntu-24.04",
    location: "fsn1",
    sshKeys: [],
    networkIds: [network.id],
    firewallIds: [firewall.id],
    volumeIds: [volume.volume.id],
    placementGroupId: group.id,
  });
  await clock.runUntil(provider.waitForAction(created.action.id, { clock }));
  return {
    server: created.server,
    network,
    firewall,
    volume: volume.volume,
    group,
  };
}

describe("fake Hetzner server routes", () => {
  it("gives a new server a private IP inside the subnet of its zone", async () => {
    const fake = setup();
    const { server, network } = await linkedServer(fake);
    expect(server.privateNetworks).toEqual([
      { networkId: network.id, ip: "10.0.0.2" },
    ]);
  });

  it("lists a new server on its network, firewall, volume and placement group", async () => {
    const fake = setup();
    const { server, network, firewall, volume, group } =
      await linkedServer(fake);
    const { provider } = fake;
    expect((await provider.getNetwork(network.id))?.serverIds).toEqual([
      server.id,
    ]);
    expect((await provider.getFirewall(firewall.id))?.appliedTo).toEqual([
      { type: "server", serverId: server.id },
    ]);
    expect((await provider.getVolume(volume.id))?.assignee).toEqual({
      type: "server",
      id: server.id,
    });
    expect((await provider.getPlacementGroup(group.id))?.serverIds).toEqual([
      server.id,
    ]);
    expect(server.placementGroupId).toBe(group.id);
  });

  it("refuses a network without a subnet in the server's zone", async () => {
    const fake = setup();
    const network = await fake.provider.createNetwork({
      name: "us-net",
      ipRange: "10.1.0.0/16",
      subnets: [{ ipRange: "10.1.0.0/24", networkZone: "us-east" }],
    });
    await expect(
      fake.provider.createServer({
        name: "web-2",
        serverType: "cx23",
        image: "ubuntu-24.04",
        location: "fsn1",
        sshKeys: [],
        networkIds: [network.id],
      }),
    ).rejects.toThrow();
  });

  it("unlinks a deleted server and drops its auto-delete primary IPs", async () => {
    const fake = setup();
    const { server, network, firewall, volume, group } =
      await linkedServer(fake);
    const { provider, clock } = fake;
    const ipv4 = server.primaryIpv4Id;
    expect(ipv4).not.toBeNull();

    const action = await provider.deleteServer(server.id);
    if (action) {
      await clock.runUntil(provider.waitForAction(action.id, { clock }));
    }

    expect(await provider.getServer(server.id)).toBeNull();
    expect((await provider.getNetwork(network.id))?.serverIds).toEqual([]);
    expect((await provider.getFirewall(firewall.id))?.appliedTo).toEqual([]);
    expect((await provider.getVolume(volume.id))?.assignee).toBeNull();
    expect((await provider.getPlacementGroup(group.id))?.serverIds).toEqual([]);
    expect(await provider.getPrimaryIp(ipv4 ?? 0)).toBeNull();
  });
});
