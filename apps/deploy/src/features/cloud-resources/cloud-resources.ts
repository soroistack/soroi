import type { CloudResourceDataByKind } from "~/providers/hetzner/capabilities";

// Every kind of Hetzner resource the mirror tracks. Each kind maps to its domain type in CloudResourceDataByKind.
export const CLOUD_RESOURCE_KINDS = [
  "server",
  "volume",
  "network",
  "firewall",
  "primary_ip",
  "floating_ip",
  "ssh_key",
  "load_balancer",
  "image",
  "certificate",
  "placement_group",
  "zone",
  "storage_box",
] as const satisfies readonly (keyof CloudResourceDataByKind)[];

export type CloudResourceKind = (typeof CLOUD_RESOURCE_KINDS)[number];

export type CloudResourceData<K extends CloudResourceKind> =
  CloudResourceDataByKind[K];

// Hetzner names allow 63 characters. Orbit adds an 8-character workspace prefix.
export const MAX_RESOURCE_NAME_LENGTH = 55;
