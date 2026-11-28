import { describe, expect, it } from "vitest";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import {
  decimalToCents,
  findPrimaryIpPrice,
  findServerTypePrice,
  getPricing,
  toPricing,
} from "~/providers/hetzner/resources/pricing";

const amount = (net: string, gross: string) => ({ net, gross });

describe("pricing", () => {
  it("converts decimal strings to cents without float error", () => {
    expect(decimalToCents("4.4900000000")).toBe(449);
    expect(decimalToCents("5.3431000000")).toBe(534);
    expect(decimalToCents("0.0050000000")).toBe(1);
    expect(decimalToCents("0.0049999999")).toBe(0);
    expect(decimalToCents("0.0572000000", 100)).toBe(572);
    expect(decimalToCents("0.1", 3)).toBe(30);
    expect(() => decimalToCents("4,49")).toThrow();
  });

  it("maps every price group and keeps the exact strings", () => {
    const pricing = toPricing({
      currency: "EUR",
      vat_rate: "19.00",
      primary_ips: [
        {
          type: "ipv4",
          prices: [
            {
              location: "fsn1",
              price_hourly: amount("0.0008000000", "0.0010000000"),
              price_monthly: amount("0.5000000000", "0.5950000000"),
            },
          ],
        },
      ],
      floating_ips: [
        {
          type: "ipv4",
          prices: [
            {
              location: "fsn1",
              price_monthly: amount("3.0000000000", "3.5700000000"),
            },
          ],
        },
      ],
      floating_ip: { price_monthly: amount("3.0000000000", "3.5700000000") },
      image: { price_per_gb_month: amount("0.0143000000", "0.0170000000") },
      volume: { price_per_gb_month: amount("0.0572000000", "0.0681000000") },
      server_backup: { percentage: "20.00" },
      server_types: [
        {
          id: 104,
          name: "cx23",
          prices: [
            {
              location: "fsn1",
              price_hourly: amount("0.0062000000", "0.0074000000"),
              price_monthly: amount("4.4900000000", "5.3431000000"),
              included_traffic: 21_990_232_555_520,
              price_per_tb_traffic: amount("1.0000000000", "1.1900000000"),
            },
          ],
        },
      ],
      load_balancer_types: [
        {
          id: 1,
          name: "lb11",
          prices: [
            {
              location: "fsn1",
              price_hourly: amount("0.0074000000", "0.0088000000"),
              price_monthly: amount("5.3900000000", "6.4141000000"),
              included_traffic: 21_990_232_555_520,
              price_per_tb_traffic: amount("1.0000000000", "1.1900000000"),
            },
          ],
        },
      ],
    });

    expect(pricing.vatRate).toBe("19.00");
    expect(findServerTypePrice(pricing, "cx23", "fsn1")?.monthly).toEqual({
      net: "4.4900000000",
      gross: "5.3431000000",
      netCents: 449,
      grossCents: 534,
    });
    expect(findServerTypePrice(pricing, "cx23", "ash")).toBeNull();
    expect(findPrimaryIpPrice(pricing, "ipv4", "fsn1")?.monthly.netCents).toBe(
      50,
    );
    expect(findPrimaryIpPrice(pricing, "ipv6", "fsn1")?.hourly.netCents).toBe(
      0,
    );
    expect(findPrimaryIpPrice(pricing, "ipv6", "fsn1")?.monthly.netCents).toBe(
      0,
    );
    expect(findPrimaryIpPrice(pricing, "ipv6", "ash")).toBeNull();
    expect(pricing.floatingIps[0]?.prices[0]?.monthly.grossCents).toBe(357);
    expect(pricing.loadBalancerTypes[0]?.prices[0]?.monthly.netCents).toBe(539);
    expect(pricing.volumePerGbMonth.net).toBe("0.0572000000");
    expect(pricing.imagePerGbMonth.net).toBe("0.0143000000");
    expect(pricing.backupPercentage).toBe("20.00");
  });

  it("reads per-location prices from the fake API", async () => {
    const fake = createFakeHetzner();
    const client = createHetznerClient({
      token: "test-token",
      fetch: fake.fetch,
    });
    const pricing = await getPricing(client);
    const eu = findServerTypePrice(pricing, "ccx13", "fsn1");
    const sin = findServerTypePrice(pricing, "ccx13", "sin");
    expect(eu?.monthly.netCents).toBeGreaterThan(0);
    expect(sin?.monthly.netCents).toBeGreaterThan(eu?.monthly.netCents ?? 0);
    expect(findServerTypePrice(pricing, "cx23", "ash")).toBeNull();
  });
});
