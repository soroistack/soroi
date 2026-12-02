import type { FirewallRule } from "~/providers/hetzner/resources/firewalls";

// SMTP (25) and SMTPS (465). Dokkr blocks outbound mail ports on every server to stop spam abuse.
export const BLOCKED_OUTBOUND_TCP_PORTS = [25, 465] as const;

const ANY_IP = ["0.0.0.0/0", "::/0"];
const MAX_PORT = 65_535;

export type EgressRule = Omit<FirewallRule, "description"> & {
  description: string;
};

function outbound(
  protocol: FirewallRule["protocol"],
  port: string | null,
  description: string,
): EgressRule {
  return {
    direction: "out",
    protocol,
    port,
    sourceIps: [],
    destinationIps: ANY_IP,
    description,
  };
}

// Rules of the Dokkr system firewall on every server. Any outbound rule turns Hetzner outbound
// traffic into allow-list mode, so these rules allow everything except TCP 25 and 465.
export function systemEgressRules(): EgressRule[] {
  return [
    outbound("tcp", "1-24", "Dokkr egress: TCP below SMTP"),
    outbound("tcp", "26-464", "Dokkr egress: TCP between SMTP and SMTPS"),
    outbound("tcp", `466-${MAX_PORT}`, "Dokkr egress: TCP above SMTPS"),
    outbound("udp", `1-${MAX_PORT}`, "Dokkr egress: all UDP"),
    outbound("icmp", null, "Dokkr egress: ICMP"),
    outbound("esp", null, "Dokkr egress: IPsec ESP"),
    outbound("gre", null, "Dokkr egress: GRE"),
  ];
}

// Hetzner port syntax: "80", "1024-5000" or "any". A missing port means every port.
export function parsePortRange(
  port: string | null | undefined,
): { from: number; to: number } | null {
  const value = port?.trim() ?? "";
  if (value === "" || value.toLowerCase() === "any") {
    return { from: 1, to: MAX_PORT };
  }
  const match = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(value);
  if (!match) return null;
  const from = Number(match[1]);
  const to = match[2] === undefined ? from : Number(match[2]);
  if (from < 1 || to > MAX_PORT || from > to) return null;
  return { from, to };
}

// Hetzner applies the union of all firewalls on a server. A tenant outbound rule that opens
// TCP 25 or 465 would undo the system firewall, so Dokkr rejects it.
export function validateTenantOutboundRules(
  rules: readonly Pick<FirewallRule, "direction" | "protocol" | "port">[],
): { ok: true } | { ok: false; reason: string } {
  for (const rule of rules) {
    if (rule.direction !== "out" || rule.protocol !== "tcp") continue;
    const range = parsePortRange(rule.port);
    if (!range) {
      return {
        ok: false,
        reason: `Port "${rule.port ?? ""}" is not valid. Use a port such as 443 or a range such as 1024-5000.`,
      };
    }
    const blocked = BLOCKED_OUTBOUND_TCP_PORTS.find(
      (port) => range.from <= port && port <= range.to,
    );
    if (blocked !== undefined) {
      return {
        ok: false,
        reason: `Outbound TCP port ${blocked} is blocked on Soroi Deploy to prevent spam. Use a mail delivery service on port 587.`,
      };
    }
  }
  return { ok: true };
}
