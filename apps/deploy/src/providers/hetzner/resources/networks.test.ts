import { describe, expect, it } from "vitest";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { hasHetznerCode } from "~/providers/hetzner/errors";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

function setup() {
  const clock = createManualClock();
  const fake = createFakeHetzner({
    clock,
    actionDurationMs: 3000,
    seed: false,
  });
  const provider = createHetznerProvider(
    createHetznerClient({ token: "test-token", fetch: fake.fetch }),
  );
  const done = async (action: { id: number }) =>
    clock.runUntil(provider.waitForAction(action.id, { clock }));
  async function server(name: string, location = "fsn1") {
    const serverType = location === "ash" ? "ccx13" : "cx23";
    const created = await provider.createServer({
      name,
      serverType,
      image: "ubuntu-24.04",
      location,
    });
    await done(created.action);
    return created.server;
  }
  return { fake, provider, done, server };
}

describe("networking against the fake API", () => {
  it("creates a network, adds a subnet and attaches and detaches a server", async () => {
    const { provider, done, server } = setup();
    const network = await provider.createNetwork({
      name: "w1-backend",
      ipRange: "10.0.0.0/16",
      labels: { "dokkr.managed": "true" },
      subnets: [{ ipRange: "10.0.1.0/24", networkZone: "eu-central" }],
    });
    expect(network.subnets).toEqual([
      {
        type: "cloud",
        ipRange: "10.0.1.0/24",
        networkZone: "eu-central",
        gateway: "10.0.0.1",
      },
    ]);

    await done(
      await provider.addNetworkSubnet(network.id, {
        ipRange: "10.0.2.0/24",
        networkZone: "us-east",
      }),
    );
    expect((await provider.getNetwork(network.id))?.subnets).toHaveLength(2);

    const web = await server("web-1");
    const attach = await provider.attachServerToNetwork(web.id, {
      networkId: network.id,
      ip: "10.0.1.5",
    });
    expect((await provider.getServer(web.id))?.privateNetworks).toEqual([]);
    await done(attach);
    expect((await provider.getServer(web.id))?.privateNetworks).toEqual([
      { networkId: network.id, ip: "10.0.1.5" },
    ]);
    expect((await provider.getNetwork(network.id))?.serverIds).toEqual([
      web.id,
    ]);

    const busy = await provider
      .deleteNetworkSubnet(network.id, "10.0.1.0/24")
      .catch((error: unknown) => error);
    expect(hasHetznerCode(busy, "conflict")).toBe(true);

    await done(await provider.detachServerFromNetwork(web.id, network.id));
    expect((await provider.getServer(web.id))?.privateNetworks).toEqual([]);
    await provider.updateNetwork(network.id, { name: "w1-renamed" });
    await provider.deleteNetwork(network.id);
    expect(await provider.getNetwork(network.id)).toBeNull();
  });

  it("refuses a server outside the subnet zones", async () => {
    const { provider, server } = setup();
    const network = await provider.createNetwork({
      name: "eu",
      ipRange: "10.0.0.0/16",
      subnets: [{ networkZone: "eu-central" }],
    });
    const us = await server("us-1", "ash");
    const error = await provider
      .attachServerToNetwork(us.id, { networkId: network.id })
      .catch((caught: unknown) => caught);
    expect(hasHetznerCode(error, "invalid_input")).toBe(true);
  });

  it("sets rules, applies and removes a firewall", async () => {
    const { provider, done, server } = setup();
    const firewall = await provider.createFirewall({
      name: "web",
      rules: [
        {
          direction: "in",
          protocol: "tcp",
          port: "22",
          sourceIps: ["0.0.0.0/0"],
          destinationIps: [],
        },
      ],
    });
    const web = await server("web-1");
    for (const action of await provider.applyFirewallToServers(firewall.id, [
      web.id,
    ]))
      await done(action);
    expect((await provider.getServer(web.id))?.firewallIds).toEqual([
      firewall.id,
    ]);
    expect((await provider.getFirewall(firewall.id))?.appliedTo).toEqual([
      { type: "server", serverId: web.id },
    ]);

    const inUse = await provider
      .deleteFirewall(firewall.id)
      .catch((error: unknown) => error);
    expect(hasHetznerCode(inUse, "conflict")).toBe(true);

    const actions = await provider.setFirewallRules(firewall.id, [
      {
        direction: "in",
        protocol: "icmp",
        port: null,
        sourceIps: ["::/0"],
        destinationIps: [],
      },
    ]);
    expect(actions).toHaveLength(2);
    expect((await provider.getFirewall(firewall.id))?.rules).toEqual([
      {
        direction: "in",
        protocol: "icmp",
        port: null,
        sourceIps: ["::/0"],
        destinationIps: [],
        description: null,
      },
    ]);

    for (const action of await provider.removeFirewallFromServers(firewall.id, [
      web.id,
    ]))
      await done(action);
    expect((await provider.getServer(web.id))?.firewallIds).toEqual([]);
    await provider.updateFirewall(firewall.id, { name: "web-2" });
    await provider.deleteFirewall(firewall.id);
    expect(await provider.getFirewall(firewall.id)).toBeNull();
  });

  it("creates, assigns and deletes primary and floating IPs", async () => {
    const { provider, done, server } = setup();
    const primary = await provider.createPrimaryIp({
      name: "edge",
      type: "ipv4",
      location: "fsn1",
      autoDelete: false,
    });
    expect(primary).toMatchObject({
      type: "ipv4",
      location: "fsn1",
      assignee: null,
      autoDelete: false,
    });

    const web = await server("web-1");
    const running = await provider
      .assignPrimaryIp(primary.id, web.id)
      .catch((error: unknown) => error);
    expect(hasHetznerCode(running, "conflict")).toBe(true);

    await done(await provider.runPowerCommand(web.id, "poweroff"));
    const current = await provider.getServer(web.id);
    const own = (await provider.listPrimaryIps()).find(
      (ip) => ip.ip === current?.ipv4,
    );
    if (!own) throw new Error("No primary IP of the server.");
    await done(await provider.unassignPrimaryIp(own.id));
    await done(await provider.assignPrimaryIp(primary.id, web.id));
    expect((await provider.getServer(web.id))?.ipv4).toBe(primary.ip);
    await done(
      await provider.changePrimaryIpDnsPtr(primary.id, {
        ip: primary.ip,
        dnsPtr: "edge.example.com",
      }),
    );
    expect((await provider.getPrimaryIp(primary.id))?.dnsPtr).toEqual([
      { ip: primary.ip, dnsPtr: "edge.example.com" },
    ]);
    await provider.deletePrimaryIp(primary.id);
    expect((await provider.getServer(web.id))?.ipv4).toBeNull();

    const floating = await provider.createFloatingIp({
      name: "vip",
      type: "ipv4",
      homeLocation: "nbg1",
    });
    await done(await provider.assignFloatingIp(floating.id, web.id));
    expect((await provider.getFloatingIp(floating.id))?.serverId).toBe(web.id);
    const us = await server("us-1", "ash");
    const far = await provider
      .assignFloatingIp(floating.id, us.id)
      .catch((error: unknown) => error);
    expect(hasHetznerCode(far, "invalid_input")).toBe(true);
    await done(await provider.unassignFloatingIp(floating.id));
    expect((await provider.getFloatingIp(floating.id))?.serverId).toBeNull();
    await provider.deleteFloatingIp(floating.id);
    expect(await provider.getFloatingIp(floating.id)).toBeNull();
  });
});
