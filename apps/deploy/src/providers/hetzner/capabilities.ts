import type { Action } from "~/providers/hetzner/actions";
import type { CloudClient, StorageBoxClient } from "~/providers/hetzner/client";
import type { Clock } from "~/providers/hetzner/clock";
import type { Certificate } from "~/providers/hetzner/resources/certificates";
import type {
  CreateFirewallInput,
  Firewall,
} from "~/providers/hetzner/resources/firewalls";
import type { FloatingIp } from "~/providers/hetzner/resources/floating-ips";
import type {
  CloudImage,
  ImageType,
} from "~/providers/hetzner/resources/images";
import type { LoadBalancer } from "~/providers/hetzner/resources/load-balancers";
import type { CloudLocation } from "~/providers/hetzner/resources/locations";
import type { Network } from "~/providers/hetzner/resources/networks";
import type { PlacementGroup } from "~/providers/hetzner/resources/placement-groups";
import type { Pricing } from "~/providers/hetzner/resources/pricing";
import type { PrimaryIp } from "~/providers/hetzner/resources/primary-ips";
import type { ServerType } from "~/providers/hetzner/resources/server-types";
import type {
  CreatedServer,
  CreateServerInput,
  MetricType,
  Server,
  ServerMetrics,
  ServerPowerCommand,
} from "~/providers/hetzner/resources/servers";
import type { SshKey } from "~/providers/hetzner/resources/ssh-keys";
import type { StorageBox } from "~/providers/hetzner/resources/storage-boxes";
import type { Volume } from "~/providers/hetzner/resources/volumes";
import type {
  DnsRecord,
  DnsRecordSet,
  DnsRecordType,
  DnsZone,
  ZoneRef,
} from "~/providers/hetzner/resources/zones";
import { getActions, waitForAction } from "~/providers/hetzner/actions";
import {
  getCertificate,
  listCertificates,
} from "~/providers/hetzner/resources/certificates";
import {
  createFirewall,
  getFirewall,
  listFirewalls,
} from "~/providers/hetzner/resources/firewalls";
import {
  getFloatingIp,
  listFloatingIps,
} from "~/providers/hetzner/resources/floating-ips";
import { getImage, listImages } from "~/providers/hetzner/resources/images";
import {
  getLoadBalancer,
  listLoadBalancers,
} from "~/providers/hetzner/resources/load-balancers";
import {
  getLocation,
  listLocations,
} from "~/providers/hetzner/resources/locations";
import {
  getNetwork,
  listNetworks,
} from "~/providers/hetzner/resources/networks";
import {
  getPlacementGroup,
  listPlacementGroups,
} from "~/providers/hetzner/resources/placement-groups";
import { getPricing } from "~/providers/hetzner/resources/pricing";
import {
  getPrimaryIp,
  listPrimaryIps,
} from "~/providers/hetzner/resources/primary-ips";
import {
  getServerType,
  listServerTypes,
} from "~/providers/hetzner/resources/server-types";
import {
  changeServerType,
  createServer,
  deleteServer,
  getServer,
  getServerMetrics,
  listServers,
  rebuildServer,
  runServerPowerCommand,
  updateServer,
} from "~/providers/hetzner/resources/servers";
import {
  createSshKey,
  deleteSshKey,
  getSshKey,
  listSshKeys,
} from "~/providers/hetzner/resources/ssh-keys";
import {
  getStorageBox,
  listStorageBoxes,
} from "~/providers/hetzner/resources/storage-boxes";
import { getVolume, listVolumes } from "~/providers/hetzner/resources/volumes";
import {
  addRecords,
  getZone,
  listRecordSets,
  listZones,
  removeRecords,
  setRecords,
} from "~/providers/hetzner/resources/zones";

interface LabelFilter {
  labelSelector?: string;
}

export interface CatalogProvider {
  listLocations: () => Promise<CloudLocation[]>;
  getLocation: (id: number) => Promise<CloudLocation | null>;
  listServerTypes: () => Promise<ServerType[]>;
  getServerType: (id: number) => Promise<ServerType | null>;
  listImages: (filter?: {
    types?: ImageType[];
    architecture?: CloudImage["architecture"];
    labelSelector?: string;
  }) => Promise<CloudImage[]>;
  getImage: (id: number) => Promise<CloudImage | null>;
}

export interface PricingProvider {
  getPricing: () => Promise<Pricing>;
}

export interface ActionProvider {
  getActions: (ids: number[]) => Promise<Action[]>;
  waitForAction: (
    id: number,
    options?: {
      onProgress?: (action: Action) => void;
      signal?: AbortSignal;
      clock?: Clock;
    },
  ) => Promise<Action>;
}

export interface ComputeProvider {
  listServers: (filter?: LabelFilter & { name?: string }) => Promise<Server[]>;
  getServer: (id: number) => Promise<Server | null>;
  createServer: (input: CreateServerInput) => Promise<CreatedServer>;
  updateServer: (
    id: number,
    changes: { name?: string; labels?: Record<string, string> },
  ) => Promise<Server>;
  deleteServer: (id: number) => Promise<Action | null>;
  runPowerCommand: (id: number, command: ServerPowerCommand) => Promise<Action>;
  rebuildServer: (
    id: number,
    input: { image: string; userData?: string },
  ) => Promise<{ action: Action; rootPassword: string | null }>;
  changeServerType: (
    id: number,
    input: { serverType: string; upgradeDisk: boolean },
  ) => Promise<Action>;
  getServerMetrics: (
    id: number,
    input: {
      types: MetricType[];
      start: Date;
      end: Date;
      stepSeconds?: number;
    },
  ) => Promise<ServerMetrics>;
  listSshKeys: (filter?: LabelFilter) => Promise<SshKey[]>;
  getSshKey: (id: number) => Promise<SshKey | null>;
  createSshKey: (input: {
    name: string;
    publicKey: string;
    labels?: Record<string, string>;
  }) => Promise<SshKey>;
  deleteSshKey: (id: number) => Promise<void>;
  listPlacementGroups: (filter?: LabelFilter) => Promise<PlacementGroup[]>;
  getPlacementGroup: (id: number) => Promise<PlacementGroup | null>;
}

export interface BlockStorageProvider {
  listVolumes: (filter?: LabelFilter) => Promise<Volume[]>;
  getVolume: (id: number) => Promise<Volume | null>;
}

export interface NetworkingProvider {
  listNetworks: (filter?: LabelFilter) => Promise<Network[]>;
  getNetwork: (id: number) => Promise<Network | null>;
  listFirewalls: (filter?: LabelFilter) => Promise<Firewall[]>;
  getFirewall: (id: number) => Promise<Firewall | null>;
  createFirewall: (input: CreateFirewallInput) => Promise<Firewall>;
  listPrimaryIps: (filter?: LabelFilter) => Promise<PrimaryIp[]>;
  getPrimaryIp: (id: number) => Promise<PrimaryIp | null>;
  listFloatingIps: (filter?: LabelFilter) => Promise<FloatingIp[]>;
  getFloatingIp: (id: number) => Promise<FloatingIp | null>;
  listLoadBalancers: (filter?: LabelFilter) => Promise<LoadBalancer[]>;
  getLoadBalancer: (id: number) => Promise<LoadBalancer | null>;
  listCertificates: (filter?: LabelFilter) => Promise<Certificate[]>;
  getCertificate: (id: number) => Promise<Certificate | null>;
}

interface RecordSetTarget {
  zone: ZoneRef;
  name: string;
  type: DnsRecordType;
}

export interface DnsProvider {
  listZones: (filter?: LabelFilter & { name?: string }) => Promise<DnsZone[]>;
  getZone: (zone: ZoneRef) => Promise<DnsZone | null>;
  listRecordSets: (
    zone: ZoneRef,
    filter?: { name?: string; types?: DnsRecordType[] },
  ) => Promise<DnsRecordSet[]>;
  addRecords: (
    target: RecordSetTarget,
    records: DnsRecord[],
    ttl?: number,
  ) => Promise<Action>;
  removeRecords: (
    target: RecordSetTarget,
    records: DnsRecord[],
  ) => Promise<Action>;
  setRecords: (
    target: RecordSetTarget,
    records: DnsRecord[],
  ) => Promise<Action>;
}

export interface StorageBoxProvider {
  listStorageBoxes: (filter?: LabelFilter) => Promise<StorageBox[]>;
  getStorageBox: (id: number) => Promise<StorageBox | null>;
}

export type CloudProvider = CatalogProvider &
  PricingProvider &
  ActionProvider &
  ComputeProvider &
  BlockStorageProvider &
  NetworkingProvider &
  DnsProvider;

// The Orbit-shaped object that the resource mirror stores for each kind of Hetzner resource.
export interface CloudResourceDataByKind {
  server: Server;
  volume: Volume;
  network: Network;
  firewall: Firewall;
  primary_ip: PrimaryIp;
  floating_ip: FloatingIp;
  ssh_key: SshKey;
  load_balancer: LoadBalancer;
  image: CloudImage;
  certificate: Certificate;
  placement_group: PlacementGroup;
  zone: DnsZone;
  storage_box: StorageBox;
}

// For background work, pass client.withPriority("background").
export function createHetznerProvider(client: CloudClient): CloudProvider {
  return {
    listLocations: () => listLocations(client),
    getLocation: (id) => getLocation(client, id),
    listServerTypes: () => listServerTypes(client),
    getServerType: (id) => getServerType(client, id),
    listImages: (filter) => listImages(client, filter),
    getImage: (id) => getImage(client, id),

    getPricing: () => getPricing(client),

    getActions: (ids) => getActions(client, ids),
    waitForAction: (id, options) => waitForAction(client, id, options),

    listServers: (filter) => listServers(client, filter),
    getServer: (id) => getServer(client, id),
    createServer: (input) => createServer(client, input),
    updateServer: (id, changes) => updateServer(client, id, changes),
    deleteServer: (id) => deleteServer(client, id),
    runPowerCommand: (id, command) =>
      runServerPowerCommand(client, id, command),
    rebuildServer: (id, input) => rebuildServer(client, id, input),
    changeServerType: (id, input) => changeServerType(client, id, input),
    getServerMetrics: (id, input) => getServerMetrics(client, id, input),
    listSshKeys: (filter) => listSshKeys(client, filter),
    getSshKey: (id) => getSshKey(client, id),
    createSshKey: (input) => createSshKey(client, input),
    deleteSshKey: (id) => deleteSshKey(client, id),
    listPlacementGroups: (filter) => listPlacementGroups(client, filter),
    getPlacementGroup: (id) => getPlacementGroup(client, id),

    listVolumes: (filter) => listVolumes(client, filter),
    getVolume: (id) => getVolume(client, id),

    listNetworks: (filter) => listNetworks(client, filter),
    getNetwork: (id) => getNetwork(client, id),
    listFirewalls: (filter) => listFirewalls(client, filter),
    getFirewall: (id) => getFirewall(client, id),
    createFirewall: (input) => createFirewall(client, input),
    listPrimaryIps: (filter) => listPrimaryIps(client, filter),
    getPrimaryIp: (id) => getPrimaryIp(client, id),
    listFloatingIps: (filter) => listFloatingIps(client, filter),
    getFloatingIp: (id) => getFloatingIp(client, id),
    listLoadBalancers: (filter) => listLoadBalancers(client, filter),
    getLoadBalancer: (id) => getLoadBalancer(client, id),
    listCertificates: (filter) => listCertificates(client, filter),
    getCertificate: (id) => getCertificate(client, id),

    listZones: (filter) => listZones(client, filter),
    getZone: (zone) => getZone(client, zone),
    listRecordSets: (zone, filter) => listRecordSets(client, zone, filter),
    addRecords: (target, records, ttl) =>
      addRecords(client, target, records, ttl),
    removeRecords: (target, records) => removeRecords(client, target, records),
    setRecords: (target, records) => setRecords(client, target, records),
  };
}

export function createHetznerStorageBoxProvider(
  client: StorageBoxClient,
): StorageBoxProvider {
  return {
    listStorageBoxes: (filter) => listStorageBoxes(client, filter),
    getStorageBox: (id) => getStorageBox(client, id),
  };
}
