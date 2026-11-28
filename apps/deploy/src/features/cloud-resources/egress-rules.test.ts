import { describe, expect, it } from "vitest";
import {
  parsePortRange,
  systemEgressRules,
  validateTenantOutboundRules,
} from "~/features/cloud-resources/egress-rules";

type Rule = Parameters<typeof validateTenantOutboundRules>[0][number];

function allowedTcpPorts(rules: ReturnType<typeof systemEgressRules>) {
  const allowed = new Set<number>();
  for (const rule of rules) {
    if (rule.direction !== "out" || rule.protocol !== "tcp") continue;
    const range = parsePortRange(rule.port);
    if (!range) throw new Error(`Bad port ${rule.port}`);
    for (let port = range.from; port <= range.to; port += 1) allowed.add(port);
  }
  return allowed;
}

describe("system egress rules", () => {
  const rules = systemEgressRules();

  it("allows every outbound TCP port except 25 and 465", () => {
    const allowed = allowedTcpPorts(rules);
    expect(allowed.has(25)).toBe(false);
    expect(allowed.has(465)).toBe(false);
    expect(allowed.size).toBe(65_535 - 2);
    for (const port of [1, 24, 26, 80, 443, 464, 466, 587, 65_535]) {
      expect(allowed.has(port)).toBe(true);
    }
  });

  it("allows all UDP and ICMP to IPv4 and IPv6", () => {
    const udp = rules.find((rule) => rule.protocol === "udp");
    expect(parsePortRange(udp?.port)).toEqual({ from: 1, to: 65_535 });
    expect(rules.some((rule) => rule.protocol === "icmp")).toBe(true);
    for (const rule of rules) {
      expect(rule.direction).toBe("out");
      expect(rule.destinationIps).toEqual(["0.0.0.0/0", "::/0"]);
      expect(rule.sourceIps).toEqual([]);
    }
  });

  it("adds no inbound rules", () => {
    expect(rules.filter((rule) => rule.direction === "in")).toEqual([]);
  });

  it("passes its own validator", () => {
    expect(validateTenantOutboundRules(rules)).toEqual({ ok: true });
  });
});

describe("parsePortRange", () => {
  it.each([
    ["80", { from: 80, to: 80 }],
    ["1024-5000", { from: 1024, to: 5000 }],
    ["any", { from: 1, to: 65_535 }],
    ["ANY", { from: 1, to: 65_535 }],
    ["", { from: 1, to: 65_535 }],
    [null, { from: 1, to: 65_535 }],
    [" 22 ", { from: 22, to: 22 }],
  ])("reads %j", (port, expected) => {
    expect(parsePortRange(port)).toEqual(expected);
  });

  it.each(["0", "65536", "500-100", "abc", "22,80", "-5", "1-"])(
    "rejects %j",
    (port) => {
      expect(parsePortRange(port)).toBeNull();
    },
  );
});

describe("validateTenantOutboundRules", () => {
  const out = (
    port: string | null,
    protocol: Rule["protocol"] = "tcp",
  ): Rule => ({ direction: "out", protocol, port });

  it.each([
    "25",
    "465",
    "20-30",
    "1-65535",
    "any",
    "460-470",
    "25-25",
    "1-25",
    "465-65535",
  ])("rejects outbound TCP %s", (port) => {
    const result = validateTenantOutboundRules([out(port)]);
    expect(result.ok).toBe(false);
  });

  it("rejects a missing port on outbound TCP", () => {
    expect(validateTenantOutboundRules([out(null)]).ok).toBe(false);
  });

  it("names the blocked port", () => {
    const result = validateTenantOutboundRules([out("400-500")]);
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.reason).toContain("465");
  });

  it.each(["24", "26", "464", "466", "443", "587", "26-464", "466-65535"])(
    "allows outbound TCP %s",
    (port) => {
      expect(validateTenantOutboundRules([out(port)])).toEqual({ ok: true });
    },
  );

  it("allows outbound UDP and ICMP on any port", () => {
    expect(
      validateTenantOutboundRules([
        out("25", "udp"),
        out("any", "udp"),
        out(null, "icmp"),
        out(null, "esp"),
        out(null, "gre"),
      ]),
    ).toEqual({ ok: true });
  });

  it("allows inbound rules on 25 and 465", () => {
    expect(
      validateTenantOutboundRules([
        { direction: "in", protocol: "tcp", port: "25" },
        { direction: "in", protocol: "tcp", port: "465" },
        { direction: "in", protocol: "tcp", port: "any" },
      ]),
    ).toEqual({ ok: true });
  });

  it("checks the destination-independent case for IPv6 rules too", () => {
    const ipv6Only = {
      direction: "out" as const,
      protocol: "tcp" as const,
      port: "25",
      destinationIps: ["::/0"],
    };
    expect(validateTenantOutboundRules([ipv6Only]).ok).toBe(false);
  });

  it("finds a bad rule among good ones", () => {
    expect(
      validateTenantOutboundRules([out("443"), out("80"), out("465")]).ok,
    ).toBe(false);
  });

  it("rejects a malformed outbound TCP port", () => {
    const result = validateTenantOutboundRules([out("http")]);
    expect(result.ok).toBe(false);
  });
});
