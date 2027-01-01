import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { env, suiteMode } from "~/platform/env";

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  blocked.addSubnet(net, bits, "ipv4");
}
for (const [net, bits] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(net, bits, "ipv6");
}

export const PRIVATE_ADDRESS = "The address points to a private network";

export const blocksPrivateHosts = () =>
  suiteMode && !env.SOROI_DOMAIN.endsWith("localhost");

export async function pinnedAddress(hostname: string) {
  if (!blocksPrivateHosts()) return null;
  const host = hostname.replace(/^\[|\]$/g, "");
  const rows = await lookup(host, { all: true, order: "ipv4first" });
  if (
    rows.some((row) =>
      blocked.check(row.address, row.family === 6 ? "ipv6" : "ipv4"),
    )
  )
    throw new Error(PRIVATE_ADDRESS);
  const address = rows[0]?.address;
  if (!address || isIP(host)) return null;
  return isIP(address) === 6 ? `[${address}]` : address;
}
