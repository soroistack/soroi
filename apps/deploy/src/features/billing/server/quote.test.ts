import { describe, expect, it } from "vitest";
import { createPricingCache } from "~/features/billing/server/pricing-cache";
import {
  buildFloatingIpQuote,
  buildLoadBalancerQuote,
  buildServerQuote,
  buildServerTypePrices,
  buildSnapshotQuote,
  buildVolumeQuote,
} from "~/features/billing/server/quote";
import { fakePricing } from "~/providers/hetzner/fake/catalog";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";
import { toPricing } from "~/providers/hetzner/resources/pricing";

const catalog = { pricing: toPricing(fakePricing()), markupBasisPoints: 2000 };

describe("quotes", () => {
  it("prices a server with backups and both primary IPs", () => {
    const quote = buildServerQuote(catalog, {
      serverType: "cx23",
      location: "fsn1",
      primaryIpv4: true,
      primaryIpv6: true,
      backups: true,
    });
    expect(quote.lines).toEqual([
      {
        kind: "server",
        label: "CX23 server in Falkenstein",
        quantity: 1,
        monthlyCents: 539,
        hourlyCents: 1,
        hourlyMillicents: 744,
      },
      {
        kind: "server_backup",
        label: "Backups for CX23 server",
        quantity: 1,
        monthlyCents: 108,
        hourlyCents: 1,
        hourlyMillicents: 149,
      },
      {
        kind: "primary_ipv4",
        label: "Primary IPv4 in Falkenstein",
        quantity: 1,
        monthlyCents: 60,
        hourlyCents: 1,
        hourlyMillicents: 84,
      },
      {
        kind: "primary_ipv6",
        label: "Primary IPv6 in Falkenstein",
        quantity: 1,
        monthlyCents: 0,
        hourlyCents: 0,
        hourlyMillicents: 0,
      },
    ]);
    expect(quote.monthlyCents).toBe(707);
  });

  it("prices volumes, snapshots, floating IPs and load balancers", () => {
    expect(buildVolumeQuote(catalog, { sizeGb: 40, location: "nbg1" })).toEqual(
      {
        lines: [
          {
            kind: "volume",
            label: "40 GB volume in Nuremberg",
            quantity: 40,
            monthlyCents: 275,
            hourlyCents: 1,
            hourlyMillicents: 377,
          },
        ],
        monthlyCents: 275,
      },
    );
    const snapshot = buildSnapshotQuote(catalog, { sizeGb: 12.3 });
    expect(snapshot.lines[0]).toMatchObject({
      label: "Snapshot (13 GB)",
      quantity: 13,
      monthlyCents: 23,
    });
    expect(
      buildFloatingIpQuote(catalog, { type: "ipv4", location: "hel1" })
        .monthlyCents,
    ).toBe(360);
    expect(
      buildLoadBalancerQuote(catalog, { type: "lb11", location: "fsn1" }).lines,
    ).toMatchObject([
      { label: "LB11 load balancer in Falkenstein", monthlyCents: 647 },
    ]);
  });

  it("throws when Hetzner does not sell the type in the location", () => {
    expect(() =>
      buildServerQuote(catalog, {
        serverType: "cx23",
        location: "sin",
        primaryIpv4: false,
        primaryIpv6: false,
        backups: false,
      }),
    ).toThrow(/no price/);
  });

  it("lists selling prices per server type and marks dedicated vCPU types", () => {
    const types = buildServerTypePrices(catalog);
    const cx23 = types.find((type) => type.name === "cx23");
    expect(cx23?.dedicatedCpu).toBe(false);
    expect(cx23?.prices.find((price) => price.location === "fsn1")).toEqual(
      expect.objectContaining({ monthlyCents: 539, hourlyMillicents: 744 }),
    );
    expect(types.find((type) => type.name === "ccx13")?.dedicatedCpu).toBe(
      true,
    );
  });
});

describe("pricing cache", () => {
  it("loads once per hour and shares one request between parallel callers", async () => {
    const clock = createManualClock();
    let loads = 0;
    const cache = createPricingCache({
      fetchPricing: () => {
        loads += 1;
        return Promise.resolve(catalog.pricing);
      },
      now: clock.now,
    });
    await Promise.all([cache.get(), cache.get()]);
    expect(loads).toBe(1);
    await clock.advance(59 * 60 * 1000);
    await cache.get();
    expect(loads).toBe(1);
    await clock.advance(2 * 60 * 1000);
    await cache.get();
    expect(loads).toBe(2);
  });

  it("retries after a failed load", async () => {
    let calls = 0;
    const cache = createPricingCache({
      fetchPricing: () => {
        calls += 1;
        return calls === 1
          ? Promise.reject(new Error("Hetzner is down"))
          : Promise.resolve(catalog.pricing);
      },
      now: () => 0,
    });
    await expect(cache.get()).rejects.toThrow("Hetzner is down");
    await expect(cache.get()).resolves.toBe(catalog.pricing);
  });
});
