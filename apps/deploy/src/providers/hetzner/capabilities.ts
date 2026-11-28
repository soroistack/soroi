import type { Action } from "~/providers/hetzner/actions";
import type { CloudClient, StorageBoxClient } from "~/providers/hetzner/client";
import type { Clock } from "~/providers/hetzner/clock";
import type {
  Certificate,
  CreateCertificateInput,
} from "~/providers/hetzner/resources/certificates";
import type {
  CreateFirewallInput,
  Firewall,
} from "~/providers/hetzner/resources/firewalls";
import type {
  CreateFloatingIpInput,
  FloatingIp,
} from "~/providers/hetzner/resources/floating-ips";
import type {
  CloudImage,
  ImageType,
} from "~/providers/hetzner/resources/images";
import type {
  CreateLoadBalancerInput,
  LoadBalancer,
  LoadBalancerAlgorithm,
  LoadBalancerService,
} from "~/providers/hetzner/resources/load-balancers";
import type { CloudLocation } from "~/providers/hetzner/resources/locations";
import type {
  CreateNetworkInput,
  Network,
} from "~/providers/hetzner/resources/networks";
import type { PlacementGroup } from "~/providers/hetzner/resources/placement-groups";
import type { Pricing } from "~/providers/hetzner/resources/pricing";
import type {
  CreatePrimaryIpInput,
  PrimaryIp,
} from "~/providers/hetzner/resources/primary-ips";
import type { ServerType } from "~/providers/hetzner/resources/server-types";
import type {
  CreatedServer,
  CreateServerInput,
  MetricType,
  Server,
  ServerMetrics,
  ServerPowerCommand,
} from "~/providers/hetzner/resources/servers";
import type { CreatedImage } from "~/providers/hetzner/resources/snapshots";
import type { SshKey } from "~/providers/hetzner/resources/ssh-keys";
import type {
  CreateStorageBoxInput,
  SnapshotPlan,
  StorageBox,
  StorageBoxAccess,
  StorageBoxSnapshot,
  StorageBoxSubaccount,
  StorageBoxType,
  SubaccountAccess,
} from "~/providers/hetzner/resources/storage-boxes";
import type {
  CreatedVolume,
  CreateVolumeInput,
  Volume,
} from "~/providers/hetzner/resources/volumes";
import type {
  DnsRecord,
  DnsRecordSet,
  DnsRecordType,
  DnsZone,
  ZoneRef,
} from "~/providers/hetzner/resources/zones";
import { getActions, waitForAction } from "~/providers/hetzner/actions";
import {
  createCertificate,
  deleteCertificate,
  getCertificate,
  listCertificates,
} from "~/providers/hetzner/resources/certificates";
import {
  applyFirewallToServers,
  createFirewall,
  deleteFirewall,
  getFirewall,
  listFirewalls,
  removeFirewallFromServers,
  setFirewallRules,
  updateFirewall,
} from "~/providers/hetzner/resources/firewalls";
import {
  assignFloatingIp,
  changeFloatingIpDnsPtr,
  createFloatingIp,
  deleteFloatingIp,
  getFloatingIp,
  listFloatingIps,
  unassignFloatingIp,
  updateFloatingIp,
} from "~/providers/hetzner/resources/floating-ips";
import { getImage, listImages } from "~/providers/hetzner/resources/images";
import {
  addLoadBalancerServerTarget,
  addLoadBalancerService,
  changeLoadBalancerAlgorithm,
  changeLoadBalancerType,
  createLoadBalancer,
  deleteLoadBalancer,
  deleteLoadBalancerService,
  getLoadBalancer,
  listLoadBalancers,
  removeLoadBalancerServerTarget,
  updateLoadBalancerService,
} from "~/providers/hetzner/resources/load-balancers";
import {
  getLocation,
  listLocations,
} from "~/providers/hetzner/resources/locations";
import {
  addNetworkSubnet,
  attachServerToNetwork,
  createNetwork,
  deleteNetwork,
  deleteNetworkSubnet,
  detachServerFromNetwork,
  getNetwork,
  listNetworks,
  updateNetwork,
} from "~/providers/hetzner/resources/networks";
import {
  createPlacementGroup,
  deletePlacementGroup,
  getPlacementGroup,
  listPlacementGroups,
} from "~/providers/hetzner/resources/placement-groups";
import { getPricing } from "~/providers/hetzner/resources/pricing";
import {
  assignPrimaryIp,
  changePrimaryIpDnsPtr,
  createPrimaryIp,
  deletePrimaryIp,
  getPrimaryIp,
  listPrimaryIps,
  unassignPrimaryIp,
  updatePrimaryIp,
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
  setServerBackups,
  updateServer,
} from "~/providers/hetzner/resources/servers";
import {
  createServerSnapshot,
  deleteImage,
  updateImage,
} from "~/providers/hetzner/resources/snapshots";
import {
  createSshKey,
  deleteSshKey,
  getSshKey,
  listSshKeys,
} from "~/providers/hetzner/resources/ssh-keys";
import {
  changeStorageBoxType,
  createSnapshot,
  createStorageBox,
  createSubaccount,
  deleteSnapshot,
  deleteStorageBox,
  deleteSubaccount,
  getSubaccount,
  resetSubaccountPassword,
  disableSnapshotPlan,
  enableSnapshotPlan,
  getStorageBox,
  getStorageBoxActions,
  listSnapshots,
  listStorageBoxes,
  listStorageBoxTypes,
  listSubaccounts,
  resetStorageBoxPassword,
  updateStorageBoxAccess,
  waitForStorageBoxAction,
} from "~/providers/hetzner/resources/storage-boxes";
import {
  attachVolume,
  createVolume,
  deleteVolume,
  detachVolume,
  getVolume,
  listVolumes,
  resizeVolume,
  updateVolume,
} from "~/providers/hetzner/resources/volumes";
import {
  addRecords,
  changeRecordSetTtl,
  createZone,
  deleteRecordSet,
  deleteZone,
  exportZonefile,
  getZone,
  importZonefile,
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
  setBackups: (id: number, enabled: boolean) => Promise<Action>;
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
  createPlacementGroup: (input: {
    name: string;
    labels?: Record<string, string>;
  }) => Promise<PlacementGroup>;
  deletePlacementGroup: (id: number) => Promise<void>;
}

export interface BlockStorageProvider {
  listVolumes: (filter?: LabelFilter) => Promise<Volume[]>;
  getVolume: (id: number) => Promise<Volume | null>;
  createVolume: (input: CreateVolumeInput) => Promise<CreatedVolume>;
  updateVolume: (
    id: number,
    changes: { name?: string; labels?: Record<string, string> },
  ) => Promise<Volume>;
  deleteVolume: (id: number) => Promise<void>;
  attachVolume: (
    id: number,
    input: { serverId: number; automount?: boolean },
  ) => Promise<Action>;
  detachVolume: (id: number) => Promise<Action>;
  resizeVolume: (id: number, sizeGb: number) => Promise<Action>;
}

// Snapshots and backups of servers.
export interface ImageProvider {
  createServerSnapshot: (
    serverId: number,
    input: { description: string; labels?: Record<string, string> },
  ) => Promise<CreatedImage>;
  updateImage: (
    id: number,
    changes: {
      description?: string;
      type?: "snapshot";
      labels?: Record<string, string>;
    },
  ) => Promise<CloudImage>;
  deleteImage: (id: number) => Promise<void>;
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

  createNetwork: (input: CreateNetworkInput) => Promise<Network>;
  updateNetwork: (
    id: number,
    changes: { name?: string; labels?: Record<string, string> },
  ) => Promise<Network>;
  deleteNetwork: (id: number) => Promise<void>;
  addNetworkSubnet: (
    id: number,
    subnet: { ipRange: string; networkZone: string },
  ) => Promise<Action>;
  deleteNetworkSubnet: (id: number, ipRange: string) => Promise<Action>;
  attachServerToNetwork: (
    serverId: number,
    input: { networkId: number; ip?: string },
  ) => Promise<Action>;
  detachServerFromNetwork: (
    serverId: number,
    networkId: number,
  ) => Promise<Action>;

  updateFirewall: (
    id: number,
    changes: { name?: string; labels?: Record<string, string> },
  ) => Promise<Firewall>;
  deleteFirewall: (id: number) => Promise<void>;
  setFirewallRules: (
    id: number,
    rules: CreateFirewallInput["rules"],
  ) => Promise<Action[]>;
  applyFirewallToServers: (
    id: number,
    serverIds: number[],
  ) => Promise<Action[]>;
  removeFirewallFromServers: (
    id: number,
    serverIds: number[],
  ) => Promise<Action[]>;

  createPrimaryIp: (input: CreatePrimaryIpInput) => Promise<PrimaryIp>;
  updatePrimaryIp: (
    id: number,
    changes: {
      name?: string;
      autoDelete?: boolean;
      labels?: Record<string, string>;
    },
  ) => Promise<PrimaryIp>;
  deletePrimaryIp: (id: number) => Promise<void>;
  assignPrimaryIp: (id: number, serverId: number) => Promise<Action>;
  unassignPrimaryIp: (id: number) => Promise<Action>;
  changePrimaryIpDnsPtr: (
    id: number,
    input: { ip: string; dnsPtr: string | null },
  ) => Promise<Action>;

  createFloatingIp: (input: CreateFloatingIpInput) => Promise<FloatingIp>;
  updateFloatingIp: (
    id: number,
    changes: {
      name?: string;
      description?: string;
      labels?: Record<string, string>;
    },
  ) => Promise<FloatingIp>;
  deleteFloatingIp: (id: number) => Promise<void>;
  assignFloatingIp: (id: number, serverId: number) => Promise<Action>;
  unassignFloatingIp: (id: number) => Promise<Action>;
  changeFloatingIpDnsPtr: (
    id: number,
    input: { ip: string; dnsPtr: string | null },
  ) => Promise<Action>;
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
  createZone: (input: {
    name: string;
    ttl?: number;
    labels?: Record<string, string>;
    zonefile?: string;
  }) => Promise<{ zone: DnsZone; action: Action }>;
  deleteZone: (zone: ZoneRef) => Promise<Action>;
  exportZonefile: (zone: ZoneRef) => Promise<string>;
  importZonefile: (zone: ZoneRef, zonefile: string) => Promise<Action>;
  deleteRecordSet: (target: RecordSetTarget) => Promise<Action>;
  changeRecordSetTtl: (
    target: RecordSetTarget,
    ttl: number | null,
  ) => Promise<Action>;
}

export interface LoadBalancingProvider {
  createLoadBalancer: (
    input: CreateLoadBalancerInput,
  ) => Promise<{ loadBalancer: LoadBalancer; action: Action }>;
  deleteLoadBalancer: (id: number) => Promise<void>;
  addLoadBalancerServerTarget: (
    id: number,
    input: { serverId: number; usePrivateIp: boolean },
  ) => Promise<Action>;
  removeLoadBalancerServerTarget: (
    id: number,
    serverId: number,
  ) => Promise<Action>;
  addLoadBalancerService: (
    id: number,
    service: LoadBalancerService,
  ) => Promise<Action>;
  updateLoadBalancerService: (
    id: number,
    service: LoadBalancerService,
  ) => Promise<Action>;
  deleteLoadBalancerService: (
    id: number,
    listenPort: number,
  ) => Promise<Action>;
  changeLoadBalancerType: (id: number, type: string) => Promise<Action>;
  changeLoadBalancerAlgorithm: (
    id: number,
    algorithm: LoadBalancerAlgorithm,
  ) => Promise<Action>;
  createCertificate: (
    input: CreateCertificateInput,
  ) => Promise<{ certificate: Certificate; action: Action | null }>;
  deleteCertificate: (id: number) => Promise<void>;
}

export interface StorageBoxProvider {
  listStorageBoxes: (filter?: LabelFilter) => Promise<StorageBox[]>;
  getStorageBox: (id: number) => Promise<StorageBox | null>;
  listStorageBoxTypes: () => Promise<StorageBoxType[]>;
  getStorageBoxActions: (ids: number[]) => Promise<Action[]>;
  waitForStorageBoxAction: (
    id: number,
    options?: { clock?: Clock; signal?: AbortSignal },
  ) => Promise<Action>;
  createStorageBox: (
    input: CreateStorageBoxInput,
  ) => Promise<{ storageBox: StorageBox; action: Action }>;
  deleteStorageBox: (id: number) => Promise<Action>;
  changeStorageBoxType: (id: number, type: string) => Promise<Action>;
  resetStorageBoxPassword: (id: number, password: string) => Promise<Action>;
  updateStorageBoxAccess: (
    id: number,
    access: Partial<StorageBoxAccess>,
  ) => Promise<Action>;
  enableSnapshotPlan: (id: number, plan: SnapshotPlan) => Promise<Action>;
  disableSnapshotPlan: (id: number) => Promise<Action>;
  listSubaccounts: (id: number) => Promise<StorageBoxSubaccount[]>;
  createSubaccount: (
    id: number,
    input: {
      name?: string;
      homeDirectory: string;
      password: string;
      access: SubaccountAccess;
      description?: string;
      labels?: Record<string, string>;
    },
  ) => Promise<{ subaccountId: number; action: Action }>;
  getSubaccount: (
    id: number,
    subaccountId: number,
  ) => Promise<StorageBoxSubaccount | null>;
  resetSubaccountPassword: (
    id: number,
    subaccountId: number,
    password: string,
  ) => Promise<Action>;
  deleteSubaccount: (id: number, subaccountId: number) => Promise<Action>;
  listSnapshots: (id: number) => Promise<StorageBoxSnapshot[]>;
  createSnapshot: (
    id: number,
    input: { description?: string; labels?: Record<string, string> },
  ) => Promise<{ snapshotId: number; action: Action }>;
  deleteSnapshot: (id: number, snapshotId: number) => Promise<Action>;
}

export type CloudProvider = CatalogProvider &
  PricingProvider &
  ActionProvider &
  ComputeProvider &
  BlockStorageProvider &
  ImageProvider &
  NetworkingProvider &
  DnsProvider &
  LoadBalancingProvider;

// The Dokkr-shaped object that the resource mirror stores for each kind of Hetzner resource.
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
    setBackups: (id, enabled) => setServerBackups(client, id, enabled),
    rebuildServer: (id, input) => rebuildServer(client, id, input),
    changeServerType: (id, input) => changeServerType(client, id, input),
    getServerMetrics: (id, input) => getServerMetrics(client, id, input),
    listSshKeys: (filter) => listSshKeys(client, filter),
    getSshKey: (id) => getSshKey(client, id),
    createSshKey: (input) => createSshKey(client, input),
    deleteSshKey: (id) => deleteSshKey(client, id),
    listPlacementGroups: (filter) => listPlacementGroups(client, filter),
    getPlacementGroup: (id) => getPlacementGroup(client, id),
    createPlacementGroup: (input) => createPlacementGroup(client, input),
    deletePlacementGroup: (id) => deletePlacementGroup(client, id),

    listVolumes: (filter) => listVolumes(client, filter),
    getVolume: (id) => getVolume(client, id),
    createVolume: (input) => createVolume(client, input),
    updateVolume: (id, changes) => updateVolume(client, id, changes),
    deleteVolume: (id) => deleteVolume(client, id),
    attachVolume: (id, input) => attachVolume(client, id, input),
    detachVolume: (id) => detachVolume(client, id),
    resizeVolume: (id, sizeGb) => resizeVolume(client, id, sizeGb),

    createServerSnapshot: (serverId, input) =>
      createServerSnapshot(client, serverId, input),
    updateImage: (id, changes) => updateImage(client, id, changes),
    deleteImage: (id) => deleteImage(client, id),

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

    createNetwork: (input) => createNetwork(client, input),
    updateNetwork: (id, changes) => updateNetwork(client, id, changes),
    deleteNetwork: (id) => deleteNetwork(client, id),
    addNetworkSubnet: (id, subnet) => addNetworkSubnet(client, id, subnet),
    deleteNetworkSubnet: (id, ipRange) =>
      deleteNetworkSubnet(client, id, ipRange),
    attachServerToNetwork: (serverId, input) =>
      attachServerToNetwork(client, serverId, input),
    detachServerFromNetwork: (serverId, networkId) =>
      detachServerFromNetwork(client, serverId, networkId),

    updateFirewall: (id, changes) => updateFirewall(client, id, changes),
    deleteFirewall: (id) => deleteFirewall(client, id),
    setFirewallRules: (id, rules) => setFirewallRules(client, id, rules),
    applyFirewallToServers: (id, serverIds) =>
      applyFirewallToServers(client, id, serverIds),
    removeFirewallFromServers: (id, serverIds) =>
      removeFirewallFromServers(client, id, serverIds),

    createPrimaryIp: (input) => createPrimaryIp(client, input),
    updatePrimaryIp: (id, changes) => updatePrimaryIp(client, id, changes),
    deletePrimaryIp: (id) => deletePrimaryIp(client, id),
    assignPrimaryIp: (id, serverId) => assignPrimaryIp(client, id, serverId),
    unassignPrimaryIp: (id) => unassignPrimaryIp(client, id),
    changePrimaryIpDnsPtr: (id, input) =>
      changePrimaryIpDnsPtr(client, id, input),

    createFloatingIp: (input) => createFloatingIp(client, input),
    updateFloatingIp: (id, changes) => updateFloatingIp(client, id, changes),
    deleteFloatingIp: (id) => deleteFloatingIp(client, id),
    assignFloatingIp: (id, serverId) => assignFloatingIp(client, id, serverId),
    unassignFloatingIp: (id) => unassignFloatingIp(client, id),
    changeFloatingIpDnsPtr: (id, input) =>
      changeFloatingIpDnsPtr(client, id, input),

    listZones: (filter) => listZones(client, filter),
    getZone: (zone) => getZone(client, zone),
    listRecordSets: (zone, filter) => listRecordSets(client, zone, filter),
    addRecords: (target, records, ttl) =>
      addRecords(client, target, records, ttl),
    removeRecords: (target, records) => removeRecords(client, target, records),
    setRecords: (target, records) => setRecords(client, target, records),
    createZone: (input) => createZone(client, input),
    deleteZone: (zone) => deleteZone(client, zone),
    exportZonefile: (zone) => exportZonefile(client, zone),
    importZonefile: (zone, zonefile) => importZonefile(client, zone, zonefile),
    deleteRecordSet: (target) => deleteRecordSet(client, target),
    changeRecordSetTtl: (target, ttl) =>
      changeRecordSetTtl(client, target, ttl),

    createLoadBalancer: (input) => createLoadBalancer(client, input),
    deleteLoadBalancer: (id) => deleteLoadBalancer(client, id),
    addLoadBalancerServerTarget: (id, input) =>
      addLoadBalancerServerTarget(client, id, input),
    removeLoadBalancerServerTarget: (id, serverId) =>
      removeLoadBalancerServerTarget(client, id, serverId),
    addLoadBalancerService: (id, service) =>
      addLoadBalancerService(client, id, service),
    updateLoadBalancerService: (id, service) =>
      updateLoadBalancerService(client, id, service),
    deleteLoadBalancerService: (id, listenPort) =>
      deleteLoadBalancerService(client, id, listenPort),
    changeLoadBalancerType: (id, type) =>
      changeLoadBalancerType(client, id, type),
    changeLoadBalancerAlgorithm: (id, algorithm) =>
      changeLoadBalancerAlgorithm(client, id, algorithm),
    createCertificate: (input) => createCertificate(client, input),
    deleteCertificate: (id) => deleteCertificate(client, id),
  };
}

export function createHetznerStorageBoxProvider(
  client: StorageBoxClient,
): StorageBoxProvider {
  return {
    listStorageBoxes: (filter) => listStorageBoxes(client, filter),
    getStorageBox: (id) => getStorageBox(client, id),
    listStorageBoxTypes: () => listStorageBoxTypes(client),
    getStorageBoxActions: (ids) => getStorageBoxActions(client, ids),
    waitForStorageBoxAction: (id, options) =>
      waitForStorageBoxAction(client, id, options),
    createStorageBox: (input) => createStorageBox(client, input),
    deleteStorageBox: (id) => deleteStorageBox(client, id),
    changeStorageBoxType: (id, type) => changeStorageBoxType(client, id, type),
    resetStorageBoxPassword: (id, password) =>
      resetStorageBoxPassword(client, id, password),
    updateStorageBoxAccess: (id, access) =>
      updateStorageBoxAccess(client, id, access),
    enableSnapshotPlan: (id, plan) => enableSnapshotPlan(client, id, plan),
    disableSnapshotPlan: (id) => disableSnapshotPlan(client, id),
    listSubaccounts: (id) => listSubaccounts(client, id),
    createSubaccount: (id, input) => createSubaccount(client, id, input),
    getSubaccount: (id, subaccountId) =>
      getSubaccount(client, id, subaccountId),
    resetSubaccountPassword: (id, subaccountId, password) =>
      resetSubaccountPassword(client, id, subaccountId, password),
    deleteSubaccount: (id, subaccountId) =>
      deleteSubaccount(client, id, subaccountId),
    listSnapshots: (id) => listSnapshots(client, id),
    createSnapshot: (id, input) => createSnapshot(client, id, input),
    deleteSnapshot: (id, snapshotId) => deleteSnapshot(client, id, snapshotId),
  };
}
