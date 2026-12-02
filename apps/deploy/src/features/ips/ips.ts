import { z } from "zod/v4";
import { LOCATION_CODES } from "~/features/locations/locations";
import { parseIp } from "~/features/networks/ip-ranges";
import { resourceNameSchema } from "~/features/networks/networks";

export const IP_TYPES = ["ipv4", "ipv6"] as const;
export type IpType = (typeof IP_TYPES)[number];

export function ipTypeLabel(type: IpType) {
  return type === "ipv4" ? "IPv4" : "IPv6";
}

const id = (what: string) =>
  z.uuid().describe(`The Soroi Deploy ID of the ${what}.`);

const ipType = z
  .enum(IP_TYPES)
  .describe("ipv4 or ipv6. An IPv6 address is a /64 block.");

export const reverseDnsSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(253, "Use at most 253 characters.")
  .regex(
    /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\.?$/,
    "Enter a host name such as mail.example.com.",
  );

const reverseDnsFields = {
  ip: z
    .string()
    .trim()
    .refine((value) => parseIp(value) !== null, "Enter an IP address.")
    .optional()
    .describe(
      "The address to set. Defaults to the IPv4 address, or to <prefix>::1 of an IPv6 block.",
    ),
  dnsPtr: reverseDnsSchema
    .nullable()
    .describe(
      "Host name for the PTR record, or null to reset it to the default.",
    ),
};

export const createPrimaryIpInput = z.object({
  name: resourceNameSchema,
  type: ipType,
  location: z.enum(LOCATION_CODES).describe("Location code, e.g. fsn1."),
  autoDelete: z
    .boolean()
    .default(false)
    .describe("Delete the IP when the server it is assigned to is deleted."),
});

export const primaryIpServerInput = z.object({
  primaryIpId: id("primary IP"),
  serverId: id("server"),
});

export const primaryIpInput = z.object({ primaryIpId: id("primary IP") });

export const primaryIpReverseDnsInput = z.object({
  primaryIpId: id("primary IP"),
  ...reverseDnsFields,
});

export const createFloatingIpInput = z.object({
  name: resourceNameSchema,
  type: ipType,
  homeLocation: z
    .enum(LOCATION_CODES)
    .describe(
      "Home location code, e.g. fsn1. Servers in its network zone can use the IP.",
    ),
  description: z.string().trim().max(255).optional(),
});

export const floatingIpServerInput = z.object({
  floatingIpId: id("floating IP"),
  serverId: id("server"),
});

export const floatingIpInput = z.object({ floatingIpId: id("floating IP") });

export const floatingIpReverseDnsInput = z.object({
  floatingIpId: id("floating IP"),
  ...reverseDnsFields,
});

export const IP_OPERATIONS = [
  "primary_ip.create",
  "primary_ip.assign",
  "primary_ip.unassign",
  "primary_ip.setReverseDns",
  "primary_ip.delete",
  "floating_ip.create",
  "floating_ip.assign",
  "floating_ip.unassign",
  "floating_ip.setReverseDns",
  "floating_ip.delete",
] as const;

export const planIpInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("primary_ip.create"),
    input: createPrimaryIpInput,
  }),
  z.object({
    operation: z.literal("primary_ip.assign"),
    input: primaryIpServerInput,
  }),
  z.object({
    operation: z.literal("primary_ip.unassign"),
    input: primaryIpInput,
  }),
  z.object({
    operation: z.literal("primary_ip.setReverseDns"),
    input: primaryIpReverseDnsInput,
  }),
  z.object({
    operation: z.literal("primary_ip.delete"),
    input: primaryIpInput,
  }),
  z.object({
    operation: z.literal("floating_ip.create"),
    input: createFloatingIpInput,
  }),
  z.object({
    operation: z.literal("floating_ip.assign"),
    input: floatingIpServerInput,
  }),
  z.object({
    operation: z.literal("floating_ip.unassign"),
    input: floatingIpInput,
  }),
  z.object({
    operation: z.literal("floating_ip.setReverseDns"),
    input: floatingIpReverseDnsInput,
  }),
  z.object({
    operation: z.literal("floating_ip.delete"),
    input: floatingIpInput,
  }),
]);

// The address whose PTR Dokkr sets by default: the IPv4 itself, or <prefix>::1 of an IPv6 block.
export function defaultPtrAddress(ip: string) {
  const [address = ip] = ip.split("/");
  if (!address.includes(":")) return address;
  return address.endsWith("::") ? `${address}1` : address;
}
