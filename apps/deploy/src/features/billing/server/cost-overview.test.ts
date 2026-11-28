import { describe, expect, it } from "vitest";
import { buildCostOverview } from "~/features/billing/server/cost-overview";
import {
  buildFloatingIpQuote,
  buildLoadBalancerQuote,
  buildPrimaryIpQuote,
  buildServerQuote,
  buildSnapshotQuote,
  buildVolumeQuote,
} from "~/features/billing/server/quote";
import { createHetznerProvider } from "~/providers/hetzner/capabilities";
import { createHetznerClient } from "~/providers/hetzner/client";
import { fakePricing } from "~/providers/hetzner/fake/catalog";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";
import { toPricing } from "~/providers/hetzner/resources/pricing";

const catalog = { pricing: toPricing(fakePricing()), markupBasisPoints: 0 };
const PROJECT = "project-1";

function monthly(quote: { monthlyCents: number }) {
  return quote.monthlyCents;
}

function setup() {
  const fake = createFakeHetzner({
    seed: false,
    clock: createManualClock(),
    actionDurationMs: 0,
  });
  const provider = createHetznerProvider(
    createHetznerClient({ token: "test-token", fetch: fake.fetch }),
  );
  const server = async (
    name: string,
    publicNet: { enableIpv4: boolean; enableIpv6: boolean },
  ) => {
    const created = await provider.createServer({
      name,
      serverType: "cx23",
      image: "ubuntu-24.04",
      location: "fsn1",
      publicNet,
    });
    const data = await provider.getServer(created.server.id);
    if (!data) throw new Error("No fake server.");
    return { id: `row-${name}`, name, hetznerProjectId: PROJECT, data };
  };
  return { provider, server };
}

describe("cost overview", () => {
  it("prices each server with its IPs, backups and attached volumes", async () => {
    const { provider, server } = setup();
    const web = await server("web", { enableIpv4: true, enableIpv6: true });
    const backedUp = { ...web, data: { ...web.data, backupWindow: "22-02" } };
    const quiet = await server("quiet", {
      enableIpv4: false,
      enableIpv6: true,
    });
    const disk = await provider.createVolume({
      name: "data",
      sizeGb: 40,
      location: "fsn1",
      serverId: web.data.id,
    });
    const attached = await provider.getVolume(disk.volume.id);
    if (!attached) throw new Error("No fake volume.");

    const overview = buildCostOverview(catalog, {
      servers: [backedUp, quiet],
      volumes: [
        {
          id: "row-data",
          name: "data",
          hetznerProjectId: PROJECT,
          data: attached,
        },
      ],
      primaryIps: [],
      floatingIps: [],
      loadBalancers: [],
      images: [],
    });

    const webQuote = buildServerQuote(catalog, {
      serverType: "cx23",
      location: "fsn1",
      primaryIpv4: true,
      primaryIpv6: true,
      backups: true,
    });
    const diskCents = monthly(
      buildVolumeQuote(catalog, { sizeGb: 40, location: "fsn1" }),
    );
    const [first, second] = overview.servers;
    expect(first).toMatchObject({
      id: "row-web",
      name: "web",
      serverType: "cx23",
      location: "fsn1",
      city: "Falkenstein",
      unpricedParts: 0,
      monthlyCents: webQuote.monthlyCents + diskCents,
    });
    expect(first?.parts.map((part) => part.label)).toEqual([
      "Server",
      "Daily backups",
      "Primary IPv4",
      "Primary IPv6",
      "Extra disk data · 40 GB",
    ]);
    expect(first?.parts.at(-1)?.monthlyCents).toBe(diskCents);
    expect(second?.parts.map((part) => part.kind)).toEqual([
      "server",
      "primary_ipv6",
    ]);
    expect(overview.others).toEqual([]);
    expect(overview.totalCents).toBe(
      (first?.monthlyCents ?? 0) + (second?.monthlyCents ?? 0),
    );
    expect(overview.totalCents).toBeGreaterThan(0);
  });

  it("lists loose volumes, IPs, load balancers and sized snapshots on their own rows", async () => {
    const { provider, server } = setup();
    const web = await server("web", { enableIpv4: true, enableIpv6: false });
    const loose = await provider.createVolume({
      name: "spare",
      sizeGb: 10,
      location: "nbg1",
    });
    const spareIp = await provider.createPrimaryIp({
      name: "spare-ip",
      type: "ipv4",
      location: "fsn1",
      autoDelete: false,
    });
    const ownIps = (await provider.listPrimaryIps()).filter(
      (ip) => ip.id === web.data.primaryIpv4Id,
    );
    const floating = await provider.createFloatingIp({
      name: "vip",
      type: "ipv4",
      homeLocation: "fsn1",
    });
    const balancer = await provider.createLoadBalancer({
      name: "edge",
      type: "lb11",
      location: "fsn1",
      algorithm: "round_robin",
    });
    const snapshot = await provider.createServerSnapshot(web.data.id, {
      description: "before upgrade",
    });
    const image = await provider.getImage(snapshot.image.id);
    if (!image) throw new Error("No fake image.");
    const row = <T>(id: string, name: string, data: T) => ({
      id,
      name,
      hetznerProjectId: PROJECT,
      data,
    });

    const overview = buildCostOverview(catalog, {
      servers: [web],
      volumes: [row("v", "spare", loose.volume)],
      primaryIps: [
        ...ownIps.map((ip) => row("own-ip", "own", ip)),
        row("ip", "spare-ip", spareIp),
      ],
      floatingIps: [row("fip", "vip", floating)],
      loadBalancers: [row("lb", "edge", balancer.loadBalancer)],
      images: [
        row("snap", "before upgrade", { ...image, imageSizeGb: 2.4 }),
        row("unsized", "pending", { ...image, imageSizeGb: null }),
        row("backup", "nightly", {
          ...image,
          type: "backup" as const,
          imageSizeGb: 3,
        }),
      ],
    });

    expect(ownIps).toHaveLength(1);
    expect(
      overview.others.map(({ id, kind, detail }) => ({ id, kind, detail })),
    ).toEqual([
      {
        id: "v",
        kind: "volume",
        detail: "10 GB · not attached · Nuremberg",
      },
      {
        id: "ip",
        kind: "primary_ip",
        detail: `IPv4 ${spareIp.ip} · not on a server · Falkenstein`,
      },
      {
        id: "fip",
        kind: "floating_ip",
        detail: `Floating IPv4 ${floating.ip} · not assigned`,
      },
      {
        id: "lb",
        kind: "load_balancer",
        detail: "LB11 load balancer · Falkenstein",
      },
      { id: "snap", kind: "snapshot", detail: "Snapshot · 3 GB" },
    ]);
    const expected = [
      buildVolumeQuote(catalog, { sizeGb: 10, location: "nbg1" }),
      buildPrimaryIpQuote(catalog, { type: "ipv4", location: "fsn1" }),
      buildFloatingIpQuote(catalog, { type: "ipv4", location: "fsn1" }),
      buildLoadBalancerQuote(catalog, { type: "lb11", location: "fsn1" }),
      buildSnapshotQuote(catalog, { sizeGb: 2.4 }),
    ].map(monthly);
    expect(overview.others.map((entry) => entry.monthlyCents)).toEqual(
      expected,
    );
    expect(overview.totalCents).toBe(
      (overview.servers[0]?.monthlyCents ?? 0) +
        expected.reduce((sum, cents) => sum + cents, 0),
    );
    expect(overview.unpricedCount).toBe(0);
  });

  it("keeps a server without a list price but leaves it out of the total", async () => {
    const { server } = setup();
    const web = await server("web", { enableIpv4: true, enableIpv6: true });
    const retired = {
      ...web,
      data: {
        ...web.data,
        serverType: { ...web.data.serverType, name: "cx11-retired" },
      },
    };

    const overview = buildCostOverview(catalog, {
      servers: [retired],
      volumes: [],
      primaryIps: [],
      floatingIps: [],
      loadBalancers: [],
      images: [],
    });

    expect(overview.servers[0]).toMatchObject({
      parts: [],
      monthlyCents: 0,
      unpricedParts: 1,
    });
    expect(overview.totalCents).toBe(0);
    expect(overview.unpricedCount).toBe(1);
  });
});
