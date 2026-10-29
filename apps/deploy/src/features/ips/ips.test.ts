import { describe, expect, it } from "vitest";
import {
  createFloatingIpInput,
  defaultPtrAddress,
  primaryIpReverseDnsInput,
} from "~/features/ips/ips";

describe("IP input", () => {
  it("picks the default PTR address", () => {
    expect(defaultPtrAddress("198.51.100.7")).toBe("198.51.100.7");
    expect(defaultPtrAddress("2001:db8:3e9::/64")).toBe("2001:db8:3e9::1");
  });

  it("checks reverse DNS host names", () => {
    const primaryIpId = "00000000-0000-4000-8000-000000000001";
    expect(
      primaryIpReverseDnsInput.parse({
        primaryIpId,
        dnsPtr: "Mail.Example.com",
      }).dnsPtr,
    ).toBe("mail.example.com");
    expect(
      primaryIpReverseDnsInput.safeParse({ primaryIpId, dnsPtr: null }).success,
    ).toBe(true);
    expect(
      primaryIpReverseDnsInput.safeParse({ primaryIpId, dnsPtr: "not a host" })
        .success,
    ).toBe(false);
    expect(
      primaryIpReverseDnsInput.safeParse({
        primaryIpId,
        dnsPtr: "x.y",
        ip: "nope",
      }).success,
    ).toBe(false);
  });

  it("accepts known locations only", () => {
    expect(
      createFloatingIpInput.safeParse({
        name: "vip",
        type: "ipv4",
        homeLocation: "fsn1",
      }).success,
    ).toBe(true);
    expect(
      createFloatingIpInput.safeParse({
        name: "vip",
        type: "ipv4",
        homeLocation: "mars",
      }).success,
    ).toBe(false);
  });
});
