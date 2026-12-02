import { z } from "zod/v4";
import { parseIpv4, parseIpv6 } from "~/features/networks/ip-ranges";

// Domains Dokkr and the Soroi suite run on. Nobody may host a zone for them or their subdomains.
// The "soroi" session cookie reaches every subdomain of soroi.dev, so no tenant app may run there.
export const RESERVED_DOMAINS = [
  "kaarel.dev",
  "dokkr.dev",
  "soroi.dev",
] as const;

export const DNS_RECORD_TYPES = [
  "A",
  "AAAA",
  "CNAME",
  "MX",
  "TXT",
  "SRV",
  "CAA",
  "NS",
] as const;
export type DnsRecordType = (typeof DNS_RECORD_TYPES)[number];

export const MIN_TTL = 60;
export const MAX_TTL = 86_400;
export const DEFAULT_ZONE_TTL = 3600;
const MAX_ZONEFILE_LENGTH = 256 * 1024;

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD = /^([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

// A lower-case domain name without the trailing dot, e.g. "example.com". Null when it is not one.
export function normalizeDomain(value: string) {
  const name = value.trim().toLowerCase().replace(/\.$/, "");
  const labels = name.split(".");
  if (name.length > 253 || labels.length < 2) return null;
  const tld = labels.at(-1) ?? "";
  if (!TLD.test(tld)) return null;
  return labels.every((label) => LABEL.test(label)) ? name : null;
}

export function isReservedDomain(name: string) {
  return RESERVED_DOMAINS.some(
    (domain) => name === domain || name.endsWith(`.${domain}`),
  );
}

// True when one name is the other or lies inside it, e.g. "a.example.com" and "example.com".
export function domainsOverlap(a: string, b: string) {
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

export const zoneNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a domain name.")
  .transform((value, ctx) => {
    const name = normalizeDomain(value);
    if (!name) {
      ctx.addIssue({
        code: "custom",
        message: "Enter a domain name such as example.com.",
      });
      return z.NEVER;
    }
    if (isReservedDomain(name)) {
      ctx.addIssue({
        code: "custom",
        message: `Soroi Deploy cannot host ${name}. Pick a domain you own.`,
      });
      return z.NEVER;
    }
    return name;
  })
  .describe(
    "The domain, e.g. example.com. Subdomains cannot be zones. The domain's registrar must point at the nameservers Soroi Deploy shows.",
  );

const ttlSchema = z
  .int("Enter a whole number of seconds.")
  .min(MIN_TTL, `Use at least ${MIN_TTL} seconds.`)
  .max(MAX_TTL, `Use at most ${MAX_TTL} seconds.`);

const RECORD_NAME =
  /^(\*|[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?)(\.[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?)*$/;

export const recordNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Enter a name, or "@" for the domain itself.')
  .max(200, "Use at most 200 characters.")
  .refine(
    (value) => value === "@" || RECORD_NAME.test(value),
    'Use letters, digits, "-", "_" and dots, e.g. www or _dmarc. Use "@" for the domain itself.',
  )
  .describe(
    'The record name relative to the zone, e.g. "www", "_dmarc" or "@" for the domain itself.',
  );

const HOST =
  /^([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?\.$/;

// Host names in records are absolute. A missing trailing dot is added.
function absoluteHost(value: string) {
  const host = value.trim().toLowerCase();
  const absolute = host.endsWith(".") ? host : `${host}.`;
  return HOST.test(absolute) ? absolute : null;
}

function uint16(value: string | undefined) {
  if (value === undefined || !/^\d{1,5}$/.test(value)) return null;
  const number = Number(value);
  return number <= 65_535 ? number : null;
}

// Splits text into quoted strings of at most 255 characters, as TXT records need.
export function quoteTxt(text: string) {
  const escaped = (part: string) =>
    `"${part.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
  const parts: string[] = [];
  for (let start = 0; start < text.length; start += 255) {
    parts.push(escaped(text.slice(start, start + 255)));
  }
  return parts.length === 0 ? '""' : parts.join(" ");
}

// The text of a quoted TXT value, for editing.
export function unquoteTxt(value: string) {
  const parts = value.match(/"((?:[^"\\]|\\.)*)"/g);
  if (!parts) return value;
  return parts
    .map((part) => part.slice(1, -1).replace(/\\(.)/g, "$1"))
    .join("");
}

type Normalized = { ok: true; value: string } | { ok: false; message: string };

// Checks one record value and returns it in zonefile presentation format.
export function normalizeRecordValue(
  type: DnsRecordType,
  raw: string,
): Normalized {
  const value = raw.trim();
  const fail = (message: string): Normalized => ({ ok: false, message });
  switch (type) {
    case "A":
      return parseIpv4(value) !== null
        ? { ok: true, value }
        : fail(`${value || "An empty value"} is not an IPv4 address.`);
    case "AAAA":
      return parseIpv6(value.toLowerCase()) !== null
        ? { ok: true, value: value.toLowerCase() }
        : fail(`${value || "An empty value"} is not an IPv6 address.`);
    case "CNAME":
    case "NS": {
      const host = absoluteHost(value);
      return host
        ? { ok: true, value: host }
        : fail(`${value || "An empty value"} is not a host name.`);
    }
    case "MX": {
      const [priority, target, ...rest] = value.split(/\s+/);
      const host = target === undefined ? null : absoluteHost(target);
      if (uint16(priority) === null || !host || rest.length > 0) {
        return fail(
          'An MX value is "<priority> <mail host>", e.g. "10 mail.example.com".',
        );
      }
      return { ok: true, value: `${Number(priority)} ${host}` };
    }
    case "SRV": {
      const [priority, weight, port, target, ...rest] = value.split(/\s+/);
      const host =
        target === "."
          ? "."
          : target === undefined
            ? null
            : absoluteHost(target);
      if (
        uint16(priority) === null ||
        uint16(weight) === null ||
        uint16(port) === null ||
        !host ||
        rest.length > 0
      ) {
        return fail(
          'An SRV value is "<priority> <weight> <port> <target>", e.g. "10 5 5060 sip.example.com".',
        );
      }
      return {
        ok: true,
        value: `${Number(priority)} ${Number(weight)} ${Number(port)} ${host}`,
      };
    }
    case "CAA": {
      const match = /^(\d{1,3})\s+(issue|issuewild|iodef)\s+"?([^"]*)"?$/i.exec(
        value,
      );
      if (!match || Number(match[1]) > 255 || !match[3]) {
        return fail(
          'A CAA value is "<flags> <issue|issuewild|iodef> <value>", e.g. 0 issue "letsencrypt.org".',
        );
      }
      return {
        ok: true,
        value: `${Number(match[1])} ${(match[2] ?? "").toLowerCase()} "${match[3]}"`,
      };
    }
    case "TXT": {
      if (value.length > 4000) return fail("Use at most 4000 characters.");
      const quoted = /^"(?:[^"\\]|\\.)*"(\s+"(?:[^"\\]|\\.)*")*$/.test(value);
      return { ok: true, value: quoted ? value : quoteTxt(value) };
    }
  }
}

const id = (what: string) =>
  z.uuid().describe(`The Soroi Deploy ID of the ${what}.`);

export const createZoneInput = z.object({
  name: zoneNameSchema,
  ttl: ttlSchema
    .default(DEFAULT_ZONE_TTL)
    .describe("Default TTL of the zone's records in seconds."),
});

export const importZoneInput = z.object({
  zoneId: id("zone"),
  zonefile: z
    .string()
    .min(1, "Paste a zonefile.")
    .max(MAX_ZONEFILE_LENGTH, "The zonefile is too large.")
    .refine(
      (text) => /\bIN\s+[A-Z]+\b/i.test(text),
      "This does not look like a zonefile. Records look like: www 3600 IN A 192.0.2.1",
    )
    .describe(
      "A BIND zonefile. It replaces every record of the zone except SOA and the zone's own NS records.",
    ),
});

export const zoneInput = z.object({ zoneId: id("zone") });

export const setRecordInput = z
  .object({
    zoneId: id("zone"),
    name: recordNameSchema,
    type: z.enum(DNS_RECORD_TYPES),
    ttl: ttlSchema
      .nullable()
      .default(null)
      .describe("TTL in seconds, or null for the zone's default TTL."),
    values: z
      .array(z.string().max(4000))
      .min(1, "Add at least one value.")
      .max(50, "Use at most 50 values.")
      .describe(
        'Record values in zonefile format, e.g. "192.0.2.1" for A, "10 mail.example.com." for MX, a plain text for TXT.',
      ),
  })
  .superRefine((input, ctx) => {
    const result = normalizeRecordValues(input.type, input.values);
    if (!result.ok) {
      ctx.addIssue({
        code: "custom",
        path: ["values", result.index],
        message: result.message,
      });
      return;
    }
    if (input.type === "CNAME" && result.values.length > 1) {
      ctx.addIssue({
        code: "custom",
        path: ["values"],
        message: "A CNAME has exactly one value.",
      });
    }
    if (input.name === "@" && (input.type === "CNAME" || input.type === "NS")) {
      ctx.addIssue({
        code: "custom",
        path: ["type"],
        message: `The domain itself cannot have ${input.type} records. Use A, AAAA or another name.`,
      });
    }
  });

// The values in zonefile format, without duplicates. Operations send these to Hetzner.
export function normalizeRecordValues(
  type: DnsRecordType,
  raw: readonly string[],
):
  | { ok: true; values: string[] }
  | { ok: false; index: number; message: string } {
  const values: string[] = [];
  for (const [index, entry] of raw.entries()) {
    const result = normalizeRecordValue(type, entry);
    if (!result.ok) return { ok: false, index, message: result.message };
    if (!values.includes(result.value)) values.push(result.value);
  }
  return { ok: true, values };
}

export const deleteRecordInput = z.object({
  zoneId: id("zone"),
  name: recordNameSchema,
  type: z.enum(DNS_RECORD_TYPES),
});

export const DNS_OPERATIONS = [
  "zone.create",
  "zone.import",
  "zone.delete",
  "dns_record.set",
  "dns_record.delete",
] as const;

export const planDnsInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("zone.create"), input: createZoneInput }),
  z.object({ operation: z.literal("zone.import"), input: importZoneInput }),
  z.object({ operation: z.literal("zone.delete"), input: zoneInput }),
  z.object({ operation: z.literal("dns_record.set"), input: setRecordInput }),
  z.object({
    operation: z.literal("dns_record.delete"),
    input: deleteRecordInput,
  }),
]);

export const ZONE_STATUSES = [
  "active",
  "pending_delegation",
  "updating",
  "error",
] as const;
export type ZoneStatus = (typeof ZONE_STATUSES)[number];

// A zone serves the internet only once the registrar delegates to the assigned nameservers.
export function zoneStatusOf(zone: {
  status: "ok" | "updating" | "error";
  delegationStatus: string | null;
}): ZoneStatus {
  if (zone.status === "error") return "error";
  if (zone.status === "updating") return "updating";
  return zone.delegationStatus === "valid" ? "active" : "pending_delegation";
}

// The record name as a full host name, e.g. "www" in example.com is "www.example.com".
export function fullRecordName(name: string, zone: string) {
  return name === "@" ? zone : `${name}.${zone}`;
}

// The servers that a zone's A and AAAA records point at, most records first.
// A server answers on its IPv4 and on any address in its IPv6 /64.
export function serversPointedAt(
  recordSets: readonly {
    type: string;
    records: readonly { value: string }[];
  }[],
  servers: readonly { id: string; ipv4: string | null; ipv6: string | null }[],
) {
  const prefixOf = (value: string) => {
    const parsed = parseIpv6(value.split("/")[0] ?? "");
    return parsed === null ? null : parsed >> 64n;
  };
  const hits = new Map<string, number>();
  for (const set of recordSets) {
    if (set.type !== "A" && set.type !== "AAAA") continue;
    for (const { value } of set.records) {
      const prefix = set.type === "AAAA" ? prefixOf(value) : null;
      const server = servers.find((entry) =>
        set.type === "A"
          ? entry.ipv4 === value
          : prefix !== null &&
            entry.ipv6 !== null &&
            prefixOf(entry.ipv6) === prefix,
      );
      if (server) hits.set(server.id, (hits.get(server.id) ?? 0) + 1);
    }
  }
  return servers
    .filter((server) => hits.has(server.id))
    .sort((a, b) => (hits.get(b.id) ?? 0) - (hits.get(a.id) ?? 0))
    .map((server) => server.id);
}
