import type {
  CloudResourceData,
  CloudResourceKind,
} from "~/features/cloud-resources/cloud-resources";
import type {
  CloudProvider,
  StorageBoxProvider,
} from "~/providers/hetzner/capabilities";

// The columns the mirror copies out of a resource's data for lookups and filters.
export interface ResourceFields {
  hetznerId: string;
  hetznerName: string;
  labels: Record<string, string>;
  status: string | null;
  location: string | null;
}

type Describers = {
  [K in CloudResourceKind]: (data: CloudResourceData<K>) => ResourceFields;
};

function base(data: {
  id: number;
  name: string;
  labels: Record<string, string>;
}) {
  return {
    hetznerId: String(data.id),
    hetznerName: data.name,
    labels: data.labels,
    status: null,
    location: null,
  };
}

const DESCRIBERS: Describers = {
  server: (data) => ({
    ...base(data),
    status: data.status,
    location: data.location,
  }),
  volume: (data) => ({
    ...base(data),
    status: data.status,
    location: data.location,
  }),
  network: base,
  firewall: base,
  primary_ip: (data) => ({ ...base(data), location: data.location }),
  floating_ip: (data) => ({ ...base(data), location: data.homeLocation }),
  ssh_key: base,
  load_balancer: (data) => ({ ...base(data), location: data.location }),
  image: (data) => ({
    ...base({ ...data, name: data.name ?? data.description }),
    status: data.status,
  }),
  certificate: (data) => ({ ...base(data), status: data.issuance }),
  placement_group: base,
  zone: (data) => ({ ...base(data), status: data.status }),
  storage_box: (data) => ({
    ...base(data),
    status: data.status,
    location: data.location,
  }),
};

export function describeResource<K extends CloudResourceKind>(
  kind: K,
  data: CloudResourceData<K>,
): ResourceFields {
  const describe: (data: CloudResourceData<K>) => ResourceFields =
    DESCRIBERS[kind];
  return describe(data);
}

export interface ProjectProviders {
  cloud: CloudProvider;
  storageBox: StorageBoxProvider;
}

type Listers = {
  [K in CloudResourceKind]: (
    providers: ProjectProviders,
  ) => Promise<CloudResourceData<K>[]>;
};

// One paginated list per kind per project. It covers every workspace in the project.
export const RESOURCE_LISTERS: Listers = {
  server: ({ cloud }) => cloud.listServers(),
  volume: ({ cloud }) => cloud.listVolumes(),
  network: ({ cloud }) => cloud.listNetworks(),
  firewall: ({ cloud }) => cloud.listFirewalls(),
  primary_ip: ({ cloud }) => cloud.listPrimaryIps(),
  floating_ip: ({ cloud }) => cloud.listFloatingIps(),
  ssh_key: ({ cloud }) => cloud.listSshKeys(),
  load_balancer: ({ cloud }) => cloud.listLoadBalancers(),
  // System and app images are Hetzner's catalog, not project resources.
  image: ({ cloud }) => cloud.listImages({ types: ["snapshot", "backup"] }),
  certificate: ({ cloud }) => cloud.listCertificates(),
  placement_group: ({ cloud }) => cloud.listPlacementGroups(),
  zone: ({ cloud }) => cloud.listZones(),
  storage_box: ({ storageBox }) => storageBox.listStorageBoxes(),
};

export function listResourcesOfKind<K extends CloudResourceKind>(
  kind: K,
  providers: ProjectProviders,
): Promise<CloudResourceData<K>[]> {
  const list: (providers: ProjectProviders) => Promise<CloudResourceData<K>[]> =
    RESOURCE_LISTERS[kind];
  return list(providers);
}
