// IPv4 and IPv6 addresses and CIDR ranges as bigints, for validation in forms and plans.

export interface CidrRange {
  version: 4 | 6;
  // The first address of the range.
  start: bigint;
  end: bigint;
  prefix: number;
}

const IPV4_BITS = 32;
const IPV6_BITS = 128;

export function parseIpv4(value: string): bigint | null {
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  let result = 0n;
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    result = result * 256n + BigInt(octet);
  }
  return result;
}

export function parseIpv6(value: string): bigint | null {
  if (!/^[0-9a-fA-F:]+$/.test(value)) return null;
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const groups = (text: string) => (text === "" ? [] : text.split(":"));
  const head = groups(halves[0] ?? "");
  const tail = halves.length === 2 ? groups(halves[1] ?? "") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const all = [
    ...head,
    ...Array<string>(Math.max(0, missing)).fill("0"),
    ...tail,
  ];
  let result = 0n;
  for (const group of all) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
    result = (result << 16n) + BigInt(Number.parseInt(group, 16));
  }
  return result;
}

export function parseIp(value: string) {
  const v4 = parseIpv4(value);
  if (v4 !== null) return { version: 4 as const, value: v4 };
  const v6 = parseIpv6(value);
  if (v6 !== null) return { version: 6 as const, value: v6 };
  return null;
}

export function formatIpv4(value: bigint) {
  return [24n, 16n, 8n, 0n]
    .map((shift) => String((value >> shift) & 255n))
    .join(".");
}

// "10.0.0.0/16" or "2001:db8::/32". Host bits must be zero, as Hetzner expects.
export function parseCidr(
  value: string,
): { ok: true; range: CidrRange } | { ok: false; reason: string } {
  const [address = "", prefixText, ...rest] = value.trim().split("/");
  const ip = parseIp(address);
  if (
    !ip ||
    prefixText === undefined ||
    rest.length > 0 ||
    !/^\d{1,3}$/.test(prefixText)
  ) {
    return {
      ok: false,
      reason: `"${value}" is not a CIDR range. Use a form such as 10.0.0.0/16 or 2001:db8::/32.`,
    };
  }
  const bits = ip.version === 4 ? IPV4_BITS : IPV6_BITS;
  const prefix = Number(prefixText);
  if (prefix > bits) {
    return {
      ok: false,
      reason: `The prefix of "${value}" must be at most /${bits}.`,
    };
  }
  const size = 1n << BigInt(bits - prefix);
  const start = (ip.value / size) * size;
  if (start !== ip.value) {
    const canonical =
      ip.version === 4 ? `${formatIpv4(start)}/${prefix}` : null;
    return {
      ok: false,
      reason: canonical
        ? `"${value}" has host bits set. Use ${canonical}.`
        : `"${value}" has host bits set. Use the first address of the range.`,
    };
  }
  return {
    ok: true,
    range: { version: ip.version, start, end: start + size - 1n, prefix },
  };
}

const PRIVATE_IPV4 = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"];

export function rangeContains(outer: CidrRange, inner: CidrRange) {
  return (
    outer.version === inner.version &&
    inner.start >= outer.start &&
    inner.end <= outer.end
  );
}

export function rangesOverlap(a: CidrRange, b: CidrRange) {
  return a.version === b.version && a.start <= b.end && b.start <= a.end;
}

export function rangeHasIp(range: CidrRange, ip: string) {
  const parsed = parseIp(ip);
  return (
    parsed !== null &&
    parsed.version === range.version &&
    parsed.value >= range.start &&
    parsed.value <= range.end
  );
}

// RFC 1918 space: 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16.
export function isPrivateIpv4Range(range: CidrRange) {
  return PRIVATE_IPV4.some((cidr) => {
    const parsed = parseCidr(cidr);
    return parsed.ok && rangeContains(parsed.range, range);
  });
}

// "10.0.0.0/16" as a range, or null. For values that passed validation already.
export function toRange(cidr: string) {
  const parsed = parseCidr(cidr);
  return parsed.ok ? parsed.range : null;
}

// The first /24 of an IPv4 range, or the range itself when it is smaller.
export function firstSubnet(cidr: string) {
  const range = toRange(cidr);
  if (range?.version !== 4) return null;
  return `${formatIpv4(range.start)}/${Math.max(range.prefix, 24)}`;
}

// The first /24 inside the network that overlaps no existing subnet. Null when none is free.
export function nextFreeSubnet(
  networkRange: string,
  subnets: readonly string[],
) {
  const outer = toRange(networkRange);
  if (outer?.version !== 4) return null;
  const size = 256n;
  const taken = subnets.flatMap((subnet) => {
    const range = toRange(subnet);
    return range ? [range] : [];
  });
  for (let start = outer.start; start + size - 1n <= outer.end; start += size) {
    const candidate = {
      version: 4 as const,
      start,
      end: start + size - 1n,
      prefix: 24,
    };
    if (!taken.some((range) => rangesOverlap(range, candidate))) {
      return `${formatIpv4(start)}/24`;
    }
  }
  return null;
}
