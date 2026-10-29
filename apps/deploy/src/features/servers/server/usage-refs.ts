import type { Server } from "~/providers/hetzner/resources/servers";

// Billing keys per billed line: "<projectId>:<kind>:<hetznerId>". Other features use the same keys.
export function usageRef(
  projectId: string,
  kind: "server" | "server_backup" | "primary_ip",
  hetznerId: number | string,
) {
  return `${projectId}:${kind}:${hetznerId}`;
}

type IpFamily = "ipv4" | "ipv6";

// Mirror rows written before Orbit stored primary IP IDs lack the field.
export function primaryIpIdOf(server: Server, family: IpFamily) {
  const id = family === "ipv4" ? server.primaryIpv4Id : server.primaryIpv6Id;
  return id ?? null;
}

// The key of a primary IP line. A server without the IP ID falls back to a server-scoped key.
export function primaryIpRef(
  projectId: string,
  server: Server,
  family: IpFamily,
) {
  const id = primaryIpIdOf(server, family);
  return id === null
    ? `${projectId}:server_${family}:${server.id}`
    : usageRef(projectId, "primary_ip", id);
}

// Every key a server's own lines can use: the server, its backups and its primary IPs.
export function serverUsageRefs(projectId: string, server: Server) {
  return {
    server: usageRef(projectId, "server", server.id),
    backup: usageRef(projectId, "server_backup", server.id),
    ipv4: primaryIpRef(projectId, server, "ipv4"),
    ipv6: primaryIpRef(projectId, server, "ipv6"),
  };
}

// Which key a quote line of a server bills under.
export function refForQuoteLine(
  refs: ReturnType<typeof serverUsageRefs>,
  kind: string,
) {
  switch (kind) {
    case "server":
      return refs.server;
    case "server_backup":
      return refs.backup;
    case "primary_ipv4":
      return refs.ipv4;
    case "primary_ipv6":
      return refs.ipv6;
    default:
      return null;
  }
}
