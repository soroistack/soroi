import { randomInt } from "node:crypto";
import type { Server } from "~/providers/hetzner/resources/servers";
import { OWN_SERVER_TYPE } from "~/features/servers/servers";

// The stored data of an own server. It has the cloud server shape, so server lists, app
// placement and domains work unchanged. The agent fills in memory and disk once it reports.
export function ownServerData(input: {
  name: string;
  ipv4: string;
  now: Date;
}): Server {
  return {
    // Unique within the own-servers project. Far above real cloud server IDs (about 10^8),
    // so a mistaken cloud API call can never hit a real server.
    id: randomInt(2 ** 46, 2 ** 47),
    name: input.name,
    status: "running",
    createdAt: input.now.toISOString(),
    location: OWN_SERVER_TYPE,
    serverType: {
      name: OWN_SERVER_TYPE,
      cores: 0,
      memoryGb: 0,
      diskGb: 0,
      architecture: "x86",
    },
    image: null,
    ipv4: input.ipv4,
    ipv6: null,
    primaryIpv4Id: null,
    primaryIpv6Id: null,
    placementGroupId: null,
    privateNetworks: [],
    firewallIds: [],
    volumeIds: [],
    labels: {},
    locked: false,
    rescueEnabled: false,
    backupWindow: null,
    protection: { delete: false, rebuild: false },
    primaryDiskGb: 0,
    traffic: { includedBytes: null, outgoingBytes: null, ingoingBytes: null },
  };
}
