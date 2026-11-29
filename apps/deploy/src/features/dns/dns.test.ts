import { describe, expect, it } from "vitest";
import {
  createZoneInput,
  domainsOverlap,
  normalizeDomain,
  normalizeRecordValue,
  quoteTxt,
  serversPointedAt,
  setRecordInput,
  unquoteTxt,
  zoneStatusOf,
} from "~/features/dns/dns";

const zoneId = "7f1c3a9e-0d4b-4c55-9a0e-1b2c3d4e5f60";

describe("zone names", () => {
  it("normalizes domains and refuses what is not one", () => {
    expect(normalizeDomain(" Example.COM. ")).toBe("example.com");
    expect(normalizeDomain("xn--mnchen-3ya.de")).toBe("xn--mnchen-3ya.de");
    expect(normalizeDomain("localhost")).toBeNull();
    expect(normalizeDomain("-bad.com")).toBeNull();
    expect(normalizeDomain("bad_.com")).toBeNull();
    expect(normalizeDomain("example.123")).toBeNull();
    expect(normalizeDomain(`${"a".repeat(64)}.com`)).toBeNull();
  });

  it("refuses Dokkr's own domain and its subdomains", () => {
    for (const name of [
      "kaarel.dev",
      "dokkr.dev",
      "KAAREL.DEV.",
      "soroi.dev",
      "app.soroi.dev",
    ]) {
      const parsed = createZoneInput.safeParse({ name });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues[0]?.message).toMatch(/cannot host/);
    }
    expect(createZoneInput.safeParse({ name: "notkaarel.dev" }).success).toBe(
      true,
    );
  });

  it("sees parents and subdomains as overlapping", () => {
    expect(domainsOverlap("example.com", "example.com")).toBe(true);
    expect(domainsOverlap("shop.example.com", "example.com")).toBe(true);
    expect(domainsOverlap("example.com", "shop.example.com")).toBe(true);
    expect(domainsOverlap("myexample.com", "example.com")).toBe(false);
  });

  it("shows pending delegation until Hetzner reports it valid", () => {
    expect(zoneStatusOf({ status: "ok", delegationStatus: "unknown" })).toBe(
      "pending_delegation",
    );
    expect(zoneStatusOf({ status: "ok", delegationStatus: "valid" })).toBe(
      "active",
    );
    expect(zoneStatusOf({ status: "updating", delegationStatus: null })).toBe(
      "updating",
    );
  });
});

describe("record values", () => {
  it("checks each type", () => {
    expect(normalizeRecordValue("A", "192.0.2.1")).toEqual({
      ok: true,
      value: "192.0.2.1",
    });
    expect(normalizeRecordValue("A", "2001:db8::1").ok).toBe(false);
    expect(normalizeRecordValue("AAAA", "2001:DB8::1")).toEqual({
      ok: true,
      value: "2001:db8::1",
    });
    expect(normalizeRecordValue("AAAA", "192.0.2.1").ok).toBe(false);
    expect(normalizeRecordValue("CNAME", "Web.Example.com")).toEqual({
      ok: true,
      value: "web.example.com.",
    });
    expect(normalizeRecordValue("CNAME", "not a host").ok).toBe(false);
    expect(normalizeRecordValue("MX", "10 mail.example.com")).toEqual({
      ok: true,
      value: "10 mail.example.com.",
    });
    expect(normalizeRecordValue("MX", "mail.example.com").ok).toBe(false);
    expect(normalizeRecordValue("MX", "70000 mail.example.com").ok).toBe(false);
    expect(normalizeRecordValue("SRV", "10 5 5060 sip.example.com")).toEqual({
      ok: true,
      value: "10 5 5060 sip.example.com.",
    });
    expect(normalizeRecordValue("SRV", "10 5 sip.example.com").ok).toBe(false);
    expect(normalizeRecordValue("CAA", "0 issue letsencrypt.org")).toEqual({
      ok: true,
      value: '0 issue "letsencrypt.org"',
    });
    expect(normalizeRecordValue("CAA", "0 deny x").ok).toBe(false);
    expect(normalizeRecordValue("NS", "ns1.example.net.")).toEqual({
      ok: true,
      value: "ns1.example.net.",
    });
  });

  it("quotes TXT text and splits it at 255 characters", () => {
    expect(normalizeRecordValue("TXT", 'v=spf1 "a" -all')).toEqual({
      ok: true,
      value: '"v=spf1 \\"a\\" -all"',
    });
    expect(normalizeRecordValue("TXT", '"already quoted"')).toEqual({
      ok: true,
      value: '"already quoted"',
    });
    const long = "x".repeat(300);
    const quoted = quoteTxt(long);
    expect(quoted.split(" ")).toHaveLength(2);
    expect(unquoteTxt(quoted)).toBe(long);
  });
});

describe("record set input", () => {
  it("accepts a valid set and stays valid after a second parse", () => {
    const input = {
      zoneId,
      name: "WWW",
      type: "A",
      values: ["192.0.2.1", "192.0.2.2"],
    };
    const parsed = setRecordInput.parse(input);
    expect(parsed).toMatchObject({ name: "www", ttl: null });
    expect(setRecordInput.parse(parsed)).toEqual(parsed);
  });

  it("refuses bad values, CNAME sets with many values and CNAME at the apex", () => {
    const bad = setRecordInput.safeParse({
      zoneId,
      name: "www",
      type: "A",
      values: ["192.0.2.1", "nope"],
    });
    expect(bad.error?.issues[0]?.path).toEqual(["values", 1]);
    expect(
      setRecordInput.safeParse({
        zoneId,
        name: "www",
        type: "CNAME",
        values: ["a.example.com", "b.example.com"],
      }).success,
    ).toBe(false);
    const apex = setRecordInput.safeParse({
      zoneId,
      name: "@",
      type: "CNAME",
      values: ["a.example.com"],
    });
    expect(apex.error?.issues[0]?.message).toMatch(/cannot have CNAME/);
    expect(
      setRecordInput.safeParse({
        zoneId,
        name: "www",
        type: "A",
        ttl: 10,
        values: ["192.0.2.1"],
      }).success,
    ).toBe(false);
    expect(
      setRecordInput.safeParse({
        zoneId,
        name: "bad name",
        type: "A",
        values: ["192.0.2.1"],
      }).success,
    ).toBe(false);
  });
});

describe("servers a zone points at", () => {
  const servers = [
    { id: "fsn", ipv4: "203.0.113.21", ipv6: "2001:db8:21::/64" },
    { id: "hel", ipv4: "203.0.113.22", ipv6: "2001:db8:22::/64" },
    { id: "bare", ipv4: null, ipv6: null },
  ];
  const set = (type: string, ...values: string[]) => ({
    type,
    records: values.map((value) => ({ value })),
  });

  it("matches A records to IPv4 and AAAA records to the server's /64", () => {
    expect(
      serversPointedAt(
        [set("A", "203.0.113.22"), set("AAAA", "2001:db8:21:0:0:0:0:1")],
        servers,
      ),
    ).toEqual(["fsn", "hel"]);
    expect(
      serversPointedAt([set("AAAA", "2001:db8:21::abcd")], servers),
    ).toEqual(["fsn"]);
  });

  it("puts the server with the most records first", () => {
    expect(
      serversPointedAt(
        [
          set("A", "203.0.113.21"),
          set("A", "203.0.113.22"),
          set("AAAA", "2001:db8:22::1"),
        ],
        servers,
      ),
    ).toEqual(["hel", "fsn"]);
  });

  it("ignores other record types and addresses outside the workspace", () => {
    expect(
      serversPointedAt(
        [
          set("CNAME", "203.0.113.21"),
          set("TXT", "203.0.113.21"),
          set("A", "198.51.100.7"),
          set("AAAA", "2001:db8:99::1", "not-an-ip"),
        ],
        servers,
      ),
    ).toEqual([]);
    expect(serversPointedAt([], servers)).toEqual([]);
  });
});
