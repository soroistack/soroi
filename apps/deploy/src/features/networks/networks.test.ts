import { describe, expect, it } from "vitest";
import {
  firstSubnet,
  parseCidr,
  parseIpv6,
  rangeHasIp,
  toRange,
} from "~/features/networks/ip-ranges";
import {
  addSubnetInput,
  attachServerInput,
  createNetworkInput,
  networkZoneOf,
  subnetOutsideReason,
} from "~/features/networks/networks";

function messages(result: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe("IP ranges", () => {
  it("parses IPv4 and IPv6 CIDR ranges", () => {
    expect(parseCidr("10.0.0.0/16")).toMatchObject({
      ok: true,
      range: { version: 4, prefix: 16 },
    });
    expect(parseCidr("2001:db8::/32")).toMatchObject({
      ok: true,
      range: { version: 6, prefix: 32 },
    });
    expect(parseCidr("::/0")).toMatchObject({
      ok: true,
      range: { version: 6, prefix: 0 },
    });
    expect(parseIpv6("2001:db8::1")).toBe(
      0x2001_0db8_0000_0000_0000_0000_0000_0001n,
    );
  });

  it("refuses ranges with host bits and names the right one", () => {
    expect(parseCidr("10.0.0.5/16")).toEqual({
      ok: false,
      reason: '"10.0.0.5/16" has host bits set. Use 10.0.0.0/16.',
    });
    expect(parseCidr("10.0.0.0")).toMatchObject({ ok: false });
    expect(parseCidr("10.0.0.256/24")).toMatchObject({ ok: false });
    expect(parseCidr("10.0.0.0/33")).toMatchObject({ ok: false });
    expect(parseCidr("2001:db8:::/32")).toMatchObject({ ok: false });
  });

  it("checks containment and picks the first /24", () => {
    const range = toRange("10.0.1.0/24");
    if (!range) throw new Error("No range.");
    expect(rangeHasIp(range, "10.0.1.200")).toBe(true);
    expect(rangeHasIp(range, "10.0.2.1")).toBe(false);
    expect(firstSubnet("10.0.0.0/16")).toBe("10.0.0.0/24");
    expect(firstSubnet("192.168.4.0/24")).toBe("192.168.4.0/24");
  });
});

describe("network input", () => {
  const base = { name: "backend", networkZone: "eu-central" };

  it("accepts RFC 1918 ranges only", () => {
    for (const ipRange of ["10.0.0.0/16", "172.16.0.0/12", "192.168.0.0/24"]) {
      expect(createNetworkInput.safeParse({ ...base, ipRange }).success).toBe(
        true,
      );
    }
    for (const ipRange of [
      "8.8.8.0/24",
      "172.32.0.0/16",
      "192.169.0.0/16",
      "2001:db8::/48",
    ]) {
      expect(
        messages(createNetworkInput.safeParse({ ...base, ipRange })),
      ).toEqual([
        "Use a private range inside 10.0.0.0/8, 172.16.0.0/12 or 192.168.0.0/16.",
      ]);
    }
  });

  it("refuses network sizes Hetzner does not allow", () => {
    expect(
      messages(
        createNetworkInput.safeParse({ ...base, ipRange: "10.0.0.0/7" }),
      ),
    ).toHaveLength(1);
    expect(
      messages(
        createNetworkInput.safeParse({ ...base, ipRange: "10.0.0.0/25" }),
      ),
    ).toEqual(["Use a prefix from /8 to /24."]);
  });

  it("requires the first subnet inside the network range", () => {
    expect(
      createNetworkInput.safeParse({
        ...base,
        ipRange: "10.0.0.0/16",
        subnetIpRange: "10.0.5.0/24",
      }).success,
    ).toBe(true);
    const outside = createNetworkInput.safeParse({
      ...base,
      ipRange: "10.0.0.0/16",
      subnetIpRange: "10.1.0.0/24",
    });
    expect(messages(outside)).toEqual([
      "The subnet 10.1.0.0/24 is not inside the network range 10.0.0.0/16.",
    ]);
    expect(subnetOutsideReason("10.0.0.0/16", "10.0.0.0/8")).not.toBeNull();
  });

  it("checks subnets, zones and fixed IPs", () => {
    const networkId = "00000000-0000-4000-8000-000000000001";
    const serverId = "00000000-0000-4000-8000-000000000002";
    expect(
      addSubnetInput.safeParse({
        networkId,
        networkZone: "mars",
        ipRange: "10.0.1.0/24",
      }).success,
    ).toBe(false);
    expect(
      messages(
        addSubnetInput.safeParse({
          networkId,
          networkZone: "us-east",
          ipRange: "10.0.1.0/31",
        }),
      ),
    ).toEqual(["Use an IPv4 range of /30 or larger."]);
    expect(
      attachServerInput.safeParse({ networkId, serverId, ip: "10.0.1.300" })
        .success,
    ).toBe(false);
    expect(
      attachServerInput.safeParse({ networkId, serverId, ip: "10.0.1.3" })
        .success,
    ).toBe(true);
    expect(networkZoneOf("fsn1")).toBe("eu-central");
    expect(networkZoneOf("ash")).toBe("us-east");
  });
});
