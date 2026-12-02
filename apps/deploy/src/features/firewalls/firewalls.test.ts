import { describe, expect, it } from "vitest";
import {
  createFirewallInput,
  describeRule,
  firewallRuleSchema,
  normalizeRule,
  RULE_PRESETS,
} from "~/features/firewalls/firewalls";

const ANY = ["0.0.0.0/0", "::/0"];

function rulesResult(rules: unknown[]) {
  const result = createFirewallInput.safeParse({ name: "web", rules });
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.message);
}

describe("firewall rules", () => {
  it("accepts every preset", () => {
    expect(rulesResult(RULE_PRESETS.flatMap((preset) => preset.rules))).toEqual(
      [],
    );
  });

  it("needs a valid port for TCP and UDP and none for ICMP", () => {
    expect(
      rulesResult([{ direction: "in", protocol: "tcp", ips: ANY }]),
    ).toEqual(["Enter a port such as 22, a range such as 1024-5000, or any."]);
    expect(
      rulesResult([
        { direction: "in", protocol: "udp", port: "70000", ips: ANY },
      ]),
    ).toHaveLength(1);
    expect(
      rulesResult([
        { direction: "in", protocol: "tcp", port: "5000-1024", ips: ANY },
      ]),
    ).toHaveLength(1);
    expect(
      rulesResult([
        { direction: "in", protocol: "icmp", port: "22", ips: ANY },
      ]),
    ).toEqual(["ICMP has no ports. Leave the port empty."]);
    expect(
      rulesResult([
        { direction: "in", protocol: "tcp", port: "1024-5000", ips: ANY },
      ]),
    ).toEqual([]);
  });

  it("needs CIDR ranges", () => {
    expect(
      rulesResult([{ direction: "in", protocol: "tcp", port: "22", ips: [] }]),
    ).toHaveLength(1);
    expect(
      rulesResult([
        { direction: "in", protocol: "tcp", port: "22", ips: ["1.2.3.4"] },
      ]),
    ).toHaveLength(1);
    expect(
      rulesResult([
        { direction: "in", protocol: "tcp", port: "22", ips: ["1.2.3.4/32"] },
      ]),
    ).toEqual([]);
  });

  it.each([
    ["25", 25],
    ["465", 465],
    ["20-30", 25],
    ["400-500", 465],
    ["any", 25],
    ["1-65535", 25],
  ])("refuses outbound TCP %s", (port, blocked) => {
    expect(
      rulesResult([{ direction: "out", protocol: "tcp", port, ips: ANY }]),
    ).toEqual([
      `Outbound TCP port ${blocked} is blocked on Soroi Deploy to prevent spam. Use a mail delivery service on port 587.`,
    ]);
  });

  it("allows outbound 587, UDP 25 and inbound 25", () => {
    expect(
      rulesResult([
        { direction: "out", protocol: "tcp", port: "587", ips: ANY },
        { direction: "out", protocol: "udp", port: "25", ips: ANY },
        { direction: "in", protocol: "tcp", port: "25", ips: ANY },
        { direction: "out", protocol: "tcp", port: "26-464", ips: ANY },
      ]),
    ).toEqual([]);
  });

  it("normalizes and describes rules", () => {
    const rule = firewallRuleSchema.parse({
      direction: "in",
      protocol: "tcp",
      port: "any",
      ips: ANY,
    });
    expect(normalizeRule(rule)).toMatchObject({
      port: "1-65535",
      description: null,
    });
    expect(describeRule(normalizeRule(rule))).toBe(
      "Allow inbound TCP any port from anywhere",
    );
    expect(
      describeRule({
        direction: "out",
        protocol: "icmp",
        port: null,
        ips: ["10.0.0.0/8"],
      }),
    ).toBe("Allow outbound ICMP to 10.0.0.0/8");
  });
});
