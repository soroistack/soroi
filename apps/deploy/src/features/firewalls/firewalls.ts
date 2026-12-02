import { z } from "zod/v4";
import {
  BLOCKED_OUTBOUND_TCP_PORTS,
  parsePortRange,
  validateTenantOutboundRules,
} from "~/features/cloud-resources/egress-rules";
import { parseCidr } from "~/features/networks/ip-ranges";
import { resourceNameSchema } from "~/features/networks/networks";

export const FIREWALL_PROTOCOLS = ["tcp", "udp", "icmp", "gre", "esp"] as const;
export const FIREWALL_DIRECTIONS = ["in", "out"] as const;

export type FirewallProtocol = (typeof FIREWALL_PROTOCOLS)[number];
export type FirewallDirection = (typeof FIREWALL_DIRECTIONS)[number];

// Hetzner allows 50 rules per firewall and 5 firewalls per server. Dokkr's egress guard uses one.
export const MAX_FIREWALL_RULES = 50;
export const MAX_FIREWALLS_PER_SERVER = 5;
export const MAX_TENANT_FIREWALLS_PER_SERVER = MAX_FIREWALLS_PER_SERVER - 1;

export const ANY_IPS = ["0.0.0.0/0", "::/0"];
export const PRIVATE_IPS = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"];

export const EGRESS_GUARD_NOTE = `Soroi Deploy egress guard: outbound mail ports ${BLOCKED_OUTBOUND_TCP_PORTS.join("/")} blocked`;

export function protocolHasPorts(protocol: FirewallProtocol) {
  return protocol === "tcp" || protocol === "udp";
}

// One rule as tenants write it. ips are the sources of an inbound rule or the destinations of an outbound rule.
export const firewallRuleSchema = z
  .object({
    direction: z.enum(FIREWALL_DIRECTIONS),
    protocol: z.enum(FIREWALL_PROTOCOLS),
    port: z
      .string()
      .trim()
      .nullable()
      .optional()
      .describe('TCP and UDP only: "22", "1024-5000" or "any".'),
    ips: z
      .array(z.string().trim())
      .min(
        1,
        "Add at least one IP range, e.g. 0.0.0.0/0 and ::/0 for everyone.",
      )
      .max(100, "Use at most 100 IP ranges per rule.")
      .describe(
        "CIDR ranges. Sources of an inbound rule, destinations of an outbound rule.",
      ),
    description: z
      .string()
      .trim()
      .max(255, "Use at most 255 characters.")
      .nullable()
      .optional(),
  })
  .superRefine((rule, ctx) => {
    if (protocolHasPorts(rule.protocol)) {
      if (!rule.port) {
        ctx.addIssue({
          code: "custom",
          path: ["port"],
          message:
            "Enter a port such as 22, a range such as 1024-5000, or any.",
        });
      } else if (!parsePortRange(rule.port)) {
        ctx.addIssue({
          code: "custom",
          path: ["port"],
          message: `Port "${rule.port}" is not valid. Use a port from 1 to 65535 or a range such as 1024-5000.`,
        });
      }
    } else if (rule.port) {
      ctx.addIssue({
        code: "custom",
        path: ["port"],
        message: `${rule.protocol.toUpperCase()} has no ports. Leave the port empty.`,
      });
    }
    rule.ips.forEach((ip, index) => {
      const parsed = parseCidr(ip);
      if (!parsed.ok)
        ctx.addIssue({
          code: "custom",
          path: ["ips", index],
          message: parsed.reason,
        });
    });
  });

export type FirewallRuleInput = z.infer<typeof firewallRuleSchema>;

export const firewallRulesSchema = z
  .array(firewallRuleSchema)
  .max(MAX_FIREWALL_RULES, `Use at most ${MAX_FIREWALL_RULES} rules.`)
  .superRefine((rules, ctx) => {
    const outbound = validateTenantOutboundRules(
      rules.map((rule) => ({
        direction: rule.direction,
        protocol: rule.protocol,
        port: rule.port ?? null,
      })),
    );
    if (!outbound.ok)
      ctx.addIssue({ code: "custom", message: outbound.reason });
  });

// Hetzner wants no port for ICMP, GRE and ESP.
export function normalizeRule(rule: FirewallRuleInput) {
  const port = protocolHasPorts(rule.protocol) ? (rule.port ?? null) : null;
  return {
    direction: rule.direction,
    protocol: rule.protocol,
    port: port?.toLowerCase() === "any" ? "1-65535" : port,
    ips: rule.ips,
    // An empty description becomes null, as Hetzner stores it.
    description: rule.description?.trim() ? rule.description.trim() : null,
  };
}

function ipsLabel(ips: readonly string[]) {
  const set = new Set(ips);
  if (ANY_IPS.every((ip) => set.has(ip)) && set.size === 2) return "anywhere";
  return ips.join(", ");
}

// "Allow inbound TCP 22 from anywhere".
export function describeRule(rule: {
  direction: FirewallDirection;
  protocol: FirewallProtocol;
  port: string | null | undefined;
  ips: readonly string[];
}) {
  const port = protocolHasPorts(rule.protocol)
    ? ` ${rule.port === "1-65535" ? "any port" : (rule.port ?? "any port")}`
    : "";
  const target =
    rule.direction === "in"
      ? `from ${ipsLabel(rule.ips)}`
      : `to ${ipsLabel(rule.ips)}`;
  return `Allow ${rule.direction === "in" ? "inbound" : "outbound"} ${rule.protocol.toUpperCase()}${port} ${target}`;
}

// Any applied firewall blocks all inbound traffic it does not allow, and every server carries
// the egress guard. Servers launched without a firewall get this one, so SSH still works.
export const DEFAULT_FIREWALL_NAME = "default";

export const DEFAULT_FIREWALL_RULES: FirewallRuleInput[] = [
  {
    direction: "in",
    protocol: "tcp",
    port: "22",
    ips: ANY_IPS,
    description: "SSH",
  },
  {
    direction: "in",
    protocol: "icmp",
    port: null,
    ips: ANY_IPS,
    description: "Ping",
  },
];

// App servers get this one too, so Caddy answers HTTP and HTTPS.
export const WEB_FIREWALL_NAME = "web";

export const WEB_FIREWALL_RULES: FirewallRuleInput[] = [
  {
    direction: "in",
    protocol: "tcp",
    port: "80",
    ips: ANY_IPS,
    description: "HTTP",
  },
  {
    direction: "in",
    protocol: "tcp",
    port: "443",
    ips: ANY_IPS,
    description: "HTTPS",
  },
];

export interface RulePreset {
  key: string;
  label: string;
  rules: FirewallRuleInput[];
}

export const RULE_PRESETS: RulePreset[] = [
  {
    key: "ssh",
    label: "SSH",
    rules: [
      {
        direction: "in",
        protocol: "tcp",
        port: "22",
        ips: ANY_IPS,
        description: "SSH",
      },
    ],
  },
  {
    key: "web",
    label: "HTTP/HTTPS",
    rules: [
      {
        direction: "in",
        protocol: "tcp",
        port: "80",
        ips: ANY_IPS,
        description: "HTTP",
      },
      {
        direction: "in",
        protocol: "tcp",
        port: "443",
        ips: ANY_IPS,
        description: "HTTPS",
      },
    ],
  },
  {
    key: "postgres",
    label: "Postgres from private network",
    rules: [
      {
        direction: "in",
        protocol: "tcp",
        port: "5432",
        ips: PRIVATE_IPS,
        description: "Postgres from private networks",
      },
    ],
  },
  {
    key: "ping",
    label: "Ping",
    rules: [
      {
        direction: "in",
        protocol: "icmp",
        port: null,
        ips: ANY_IPS,
        description: "Ping",
      },
    ],
  },
];

const id = (what: string) =>
  z.uuid().describe(`The Soroi Deploy ID of the ${what}.`);

export const createFirewallInput = z.object({
  name: resourceNameSchema,
  rules: firewallRulesSchema.describe(
    "Inbound rules and optional outbound rules. Without outbound rules all outbound traffic is allowed, except mail ports 25 and 465.",
  ),
});

export const setFirewallRulesInput = z.object({
  firewallId: id("firewall"),
  rules: firewallRulesSchema.describe(
    "The full new rule list. It replaces every rule.",
  ),
});

export const firewallServersInput = z.object({
  firewallId: id("firewall"),
  serverIds: z
    .array(z.uuid())
    .min(1)
    .max(50)
    .describe("Soroi Deploy IDs of servers."),
});

export const renameFirewallInput = z.object({
  firewallId: id("firewall"),
  name: resourceNameSchema,
});

export const deleteFirewallInput = z.object({ firewallId: id("firewall") });

export const FIREWALL_OPERATIONS = [
  "firewall.create",
  "firewall.setRules",
  "firewall.apply",
  "firewall.remove",
  "firewall.rename",
  "firewall.delete",
] as const;

export const planFirewallInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("firewall.create"),
    input: createFirewallInput,
  }),
  z.object({
    operation: z.literal("firewall.setRules"),
    input: setFirewallRulesInput,
  }),
  z.object({
    operation: z.literal("firewall.apply"),
    input: firewallServersInput,
  }),
  z.object({
    operation: z.literal("firewall.remove"),
    input: firewallServersInput,
  }),
  z.object({
    operation: z.literal("firewall.rename"),
    input: renameFirewallInput,
  }),
  z.object({
    operation: z.literal("firewall.delete"),
    input: deleteFirewallInput,
  }),
]);
