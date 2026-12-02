import { z } from "zod/v4";
import { MAX_RESOURCE_NAME_LENGTH } from "~/features/cloud-resources/cloud-resources";
import { LOCATIONS } from "~/features/locations/locations";
import {
  isPrivateIpv4Range,
  parseCidr,
  parseIpv4,
  rangeContains,
  toRange,
} from "~/features/networks/ip-ranges";

export const NETWORK_ZONES = [
  ...new Set(LOCATIONS.map((location) => location.networkZone)),
] as [Location["networkZone"], ...Location["networkZone"][]];

type Location = (typeof LOCATIONS)[number];
export type NetworkZone = Location["networkZone"];

export function networkZoneOf(locationCode: string): NetworkZone | null {
  return (
    LOCATIONS.find((location) => location.code === locationCode)?.networkZone ??
    null
  );
}

export function locationsInZone(zone: string) {
  return LOCATIONS.filter((location) => location.networkZone === zone);
}

// Hetzner network sizes: the network from /8 to /24, subnets down to /30.
export const NETWORK_PREFIX = { min: 8, max: 24 } as const;
export const SUBNET_PREFIX_MAX = 30;

export const resourceNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(
    MAX_RESOURCE_NAME_LENGTH,
    `Use at most ${MAX_RESOURCE_NAME_LENGTH} characters.`,
  )
  .regex(
    /^[a-zA-Z0-9]([a-zA-Z0-9._-]*[a-zA-Z0-9])?$/,
    "Use letters, digits, dots, dashes and underscores. Start and end with a letter or digit.",
  );

const cidrText = z.string().trim().min(1, "Enter an IP range.");

export const networkRangeSchema = cidrText.superRefine((value, ctx) => {
  const parsed = parseCidr(value);
  if (!parsed.ok) {
    ctx.addIssue({ code: "custom", message: parsed.reason });
    return;
  }
  const { range } = parsed;
  if (range.version !== 4 || !isPrivateIpv4Range(range)) {
    ctx.addIssue({
      code: "custom",
      message:
        "Use a private range inside 10.0.0.0/8, 172.16.0.0/12 or 192.168.0.0/16.",
    });
    return;
  }
  if (range.prefix < NETWORK_PREFIX.min || range.prefix > NETWORK_PREFIX.max) {
    ctx.addIssue({
      code: "custom",
      message: `Use a prefix from /${NETWORK_PREFIX.min} to /${NETWORK_PREFIX.max}.`,
    });
  }
});

export const subnetRangeSchema = cidrText.superRefine((value, ctx) => {
  const parsed = parseCidr(value);
  if (!parsed.ok) {
    ctx.addIssue({ code: "custom", message: parsed.reason });
    return;
  }
  if (parsed.range.version !== 4 || parsed.range.prefix > SUBNET_PREFIX_MAX) {
    ctx.addIssue({
      code: "custom",
      message: `Use an IPv4 range of /${SUBNET_PREFIX_MAX} or larger.`,
    });
  }
});

// Null when the subnet fits inside the network. Otherwise the reason it does not.
export function subnetOutsideReason(networkRange: string, subnetRange: string) {
  const outer = toRange(networkRange);
  const inner = toRange(subnetRange);
  if (!outer || !inner) return null;
  return rangeContains(outer, inner)
    ? null
    : `The subnet ${subnetRange} is not inside the network range ${networkRange}.`;
}

const id = (what: string) =>
  z.uuid().describe(`The Soroi Deploy ID of the ${what}.`);
const networkZone = z
  .enum(NETWORK_ZONES)
  .describe(
    "Network zone, e.g. eu-central. Servers in this zone can join the subnet.",
  );

export const createNetworkInput = z
  .object({
    name: resourceNameSchema,
    ipRange: networkRangeSchema.describe(
      "Private IPv4 range of the network, e.g. 10.0.0.0/16.",
    ),
    networkZone,
    subnetIpRange: subnetRangeSchema
      .optional()
      .describe(
        "Range of the first subnet. Defaults to the first /24 of the network.",
      ),
  })
  .superRefine((value, ctx) => {
    if (!value.subnetIpRange) return;
    const reason = subnetOutsideReason(value.ipRange, value.subnetIpRange);
    if (reason)
      ctx.addIssue({
        code: "custom",
        message: reason,
        path: ["subnetIpRange"],
      });
  });

export const addSubnetInput = z.object({
  networkId: id("network"),
  networkZone,
  ipRange: subnetRangeSchema.describe(
    "IPv4 range inside the network, e.g. 10.0.2.0/24.",
  ),
});

export const deleteSubnetInput = z.object({
  networkId: id("network"),
  ipRange: z
    .string()
    .trim()
    .min(1)
    .describe("The range of the subnet to delete."),
});

export const attachServerInput = z.object({
  networkId: id("network"),
  serverId: id("server"),
  ip: z
    .string()
    .trim()
    .refine(
      (value) => parseIpv4(value) !== null,
      "Enter an IPv4 address such as 10.0.1.5.",
    )
    .optional()
    .describe(
      "Fixed private IP inside a subnet. Soroi Deploy picks a free one when left out.",
    ),
});

export const detachServerInput = z.object({
  networkId: id("network"),
  serverId: id("server"),
});

export const renameNetworkInput = z.object({
  networkId: id("network"),
  name: resourceNameSchema,
});

export const deleteNetworkInput = z.object({ networkId: id("network") });

export const NETWORK_OPERATIONS = [
  "network.create",
  "network.addSubnet",
  "network.deleteSubnet",
  "network.attachServer",
  "network.detachServer",
  "network.rename",
  "network.delete",
] as const;

export const planNetworkInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("network.create"),
    input: createNetworkInput,
  }),
  z.object({
    operation: z.literal("network.addSubnet"),
    input: addSubnetInput,
  }),
  z.object({
    operation: z.literal("network.deleteSubnet"),
    input: deleteSubnetInput,
  }),
  z.object({
    operation: z.literal("network.attachServer"),
    input: attachServerInput,
  }),
  z.object({
    operation: z.literal("network.detachServer"),
    input: detachServerInput,
  }),
  z.object({
    operation: z.literal("network.rename"),
    input: renameNetworkInput,
  }),
  z.object({
    operation: z.literal("network.delete"),
    input: deleteNetworkInput,
  }),
]);
