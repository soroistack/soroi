import type { CloudResponse } from "~/providers/hetzner/client";

// Static data for the fake API. Prices are plausible test values, not real Hetzner prices.

type RawLocation = CloudResponse<"/locations">["locations"][number];
type RawServerType = CloudResponse<"/server_types">["server_types"][number];
type RawImage = CloudResponse<"/images">["images"][number];
type RawPricing = CloudResponse<"/pricing">["pricing"];
type RawTrafficPrice = RawServerType["prices"][number];

const VAT = 0.19;
const TB = 1024 ** 4;

export const FAKE_LOCATIONS: RawLocation[] = [
  location(
    1,
    "fsn1",
    "Falkenstein DC Park 1",
    "DE",
    "Falkenstein",
    50.47612,
    12.370071,
    "eu-central",
  ),
  location(
    2,
    "nbg1",
    "Nuremberg DC Park 1",
    "DE",
    "Nuremberg",
    49.452102,
    11.076665,
    "eu-central",
  ),
  location(
    3,
    "hel1",
    "Helsinki DC Park 1",
    "FI",
    "Helsinki",
    60.169855,
    24.938379,
    "eu-central",
  ),
  location(
    4,
    "ash",
    "Ashburn, VA",
    "US",
    "Ashburn, VA",
    39.045821,
    -77.487073,
    "us-east",
  ),
  location(
    5,
    "hil",
    "Hillsboro, OR",
    "US",
    "Hillsboro, OR",
    45.54222,
    -122.951924,
    "us-west",
  ),
  location(
    6,
    "sin",
    "Singapore",
    "SG",
    "Singapore",
    1.283333,
    103.833333,
    "ap-southeast",
  ),
];

const EU = ["fsn1", "nbg1", "hel1"];
const ALL = FAKE_LOCATIONS.map((entry) => entry.name);

// Price factor and traffic per location.
const REGION: Record<
  string,
  { factor: number; trafficTb: number; perTb: number }
> = {
  fsn1: { factor: 1, trafficTb: 20, perTb: 1 },
  nbg1: { factor: 1, trafficTb: 20, perTb: 1 },
  hel1: { factor: 1, trafficTb: 20, perTb: 1 },
  ash: { factor: 1.2, trafficTb: 1, perTb: 1 },
  hil: { factor: 1.2, trafficTb: 1, perTb: 1 },
  sin: { factor: 1.35, trafficTb: 0.5, perTb: 7.4 },
};

interface ServerTypeSpec {
  name: string;
  cores: number;
  memory: number;
  disk: number;
  cpuType: RawServerType["cpu_type"];
  architecture: RawServerType["architecture"];
  category: string;
  monthlyNet: number;
  sold: string[];
  // Listed in these locations but not orderable.
  unavailable?: string[];
  deprecated?: boolean;
}

const SERVER_TYPE_SPECS: ServerTypeSpec[] = [
  {
    name: "cx23",
    cores: 2,
    memory: 4,
    disk: 40,
    cpuType: "shared",
    architecture: "x86",
    category: "cost_optimized",
    monthlyNet: 4.49,
    sold: EU,
  },
  {
    name: "cx33",
    cores: 4,
    memory: 8,
    disk: 80,
    cpuType: "shared",
    architecture: "x86",
    category: "cost_optimized",
    monthlyNet: 6.99,
    sold: EU,
    // Out of stock, so dev and tests can queue a launch.
    unavailable: ["hel1"],
  },
  {
    name: "cx43",
    cores: 8,
    memory: 16,
    disk: 160,
    cpuType: "shared",
    architecture: "x86",
    category: "cost_optimized",
    monthlyNet: 11.99,
    sold: EU,
  },
  {
    name: "cx53",
    cores: 16,
    memory: 32,
    disk: 320,
    cpuType: "shared",
    architecture: "x86",
    category: "cost_optimized",
    monthlyNet: 22.49,
    sold: EU,
  },
  {
    name: "cax11",
    cores: 2,
    memory: 4,
    disk: 40,
    cpuType: "shared",
    architecture: "arm",
    category: "cost_optimized",
    monthlyNet: 4.49,
    sold: EU,
  },
  {
    name: "cax21",
    cores: 4,
    memory: 8,
    disk: 80,
    cpuType: "shared",
    architecture: "arm",
    category: "cost_optimized",
    monthlyNet: 7.99,
    sold: EU,
  },
  {
    name: "cax31",
    cores: 8,
    memory: 16,
    disk: 160,
    cpuType: "shared",
    architecture: "arm",
    category: "cost_optimized",
    monthlyNet: 15.99,
    sold: EU,
  },
  {
    name: "cax41",
    cores: 16,
    memory: 32,
    disk: 320,
    cpuType: "shared",
    architecture: "arm",
    category: "cost_optimized",
    monthlyNet: 31.49,
    sold: EU,
  },
  {
    name: "cpx12",
    cores: 1,
    memory: 2,
    disk: 40,
    cpuType: "shared",
    architecture: "x86",
    category: "regular_purpose",
    monthlyNet: 5.49,
    sold: ALL,
    unavailable: ["ash", "hil"],
  },
  {
    name: "cpx22",
    cores: 2,
    memory: 4,
    disk: 80,
    cpuType: "shared",
    architecture: "x86",
    category: "regular_purpose",
    monthlyNet: 8.99,
    sold: ALL,
    unavailable: ["ash", "hil"],
  },
  {
    name: "cpx32",
    cores: 4,
    memory: 8,
    disk: 160,
    cpuType: "shared",
    architecture: "x86",
    category: "regular_purpose",
    monthlyNet: 15.49,
    sold: ALL,
    unavailable: ["ash", "hil"],
  },
  {
    name: "cpx42",
    cores: 8,
    memory: 16,
    disk: 320,
    cpuType: "shared",
    architecture: "x86",
    category: "regular_purpose",
    monthlyNet: 28.99,
    sold: ALL,
    unavailable: ["ash", "hil"],
  },
  {
    name: "ccx13",
    cores: 2,
    memory: 8,
    disk: 80,
    cpuType: "dedicated",
    architecture: "x86",
    category: "general_purpose",
    monthlyNet: 14.99,
    sold: ALL,
  },
  {
    name: "ccx23",
    cores: 4,
    memory: 16,
    disk: 160,
    cpuType: "dedicated",
    architecture: "x86",
    category: "general_purpose",
    monthlyNet: 29.49,
    sold: ALL,
  },
  {
    name: "ccx33",
    cores: 8,
    memory: 32,
    disk: 240,
    cpuType: "dedicated",
    architecture: "x86",
    category: "general_purpose",
    monthlyNet: 57.99,
    sold: ALL,
  },
  {
    name: "ccx43",
    cores: 16,
    memory: 64,
    disk: 360,
    cpuType: "dedicated",
    architecture: "x86",
    category: "general_purpose",
    monthlyNet: 114.99,
    sold: ALL,
  },
  {
    name: "ccx53",
    cores: 32,
    memory: 128,
    disk: 600,
    cpuType: "dedicated",
    architecture: "x86",
    category: "general_purpose",
    monthlyNet: 229.99,
    sold: ALL,
  },
  {
    name: "ccx63",
    cores: 48,
    memory: 192,
    disk: 960,
    cpuType: "dedicated",
    architecture: "x86",
    category: "general_purpose",
    monthlyNet: 344.99,
    sold: ALL,
  },
  {
    name: "cx22",
    cores: 2,
    memory: 4,
    disk: 40,
    cpuType: "shared",
    architecture: "x86",
    category: "cost_optimized",
    monthlyNet: 3.79,
    sold: EU,
    unavailable: EU,
    deprecated: true,
  },
];

const DEPRECATION = {
  announced: "2025-10-01T00:00:00Z",
  unavailable_after: "2026-01-01T00:00:00Z",
};

export const FAKE_SERVER_TYPES: RawServerType[] = SERVER_TYPE_SPECS.map(
  (spec, index) => ({
    id: 100 + index,
    name: spec.name,
    description: spec.name.toUpperCase(),
    cores: spec.cores,
    memory: spec.memory,
    disk: spec.disk,
    deprecated: spec.deprecated ?? false,
    deprecation: spec.deprecated ? DEPRECATION : null,
    prices: spec.sold.map((name) => trafficPrice(name, spec.monthlyNet)),
    storage_type: "local",
    cpu_type: spec.cpuType,
    category: spec.category,
    architecture: spec.architecture,
    locations: spec.sold.map((name) => ({
      id: locationId(name),
      name,
      deprecation: spec.deprecated ? DEPRECATION : null,
      recommended: !spec.deprecated && EU.includes(name),
      available: !(spec.unavailable ?? []).includes(name),
    })),
  }),
);

// The catalog with stock changes from FakeState.serverTypeStock applied.
export function fakeServerTypes(
  stock: Record<string, boolean>,
): RawServerType[] {
  return FAKE_SERVER_TYPES.map((type) => ({
    ...type,
    locations: type.locations.map((entry) => ({
      ...entry,
      available: stock[`${type.name}:${entry.name}`] ?? entry.available,
    })),
  }));
}

const LOAD_BALANCER_TYPES = [
  { id: 1, name: "lb11", monthlyNet: 5.39 },
  { id: 2, name: "lb21", monthlyNet: 16.4 },
  { id: 3, name: "lb31", monthlyNet: 32.9 },
];

const IMAGE_SPECS: {
  name: string;
  flavor: RawImage["os_flavor"];
  version: string;
}[] = [
  { name: "ubuntu-24.04", flavor: "ubuntu", version: "24.04" },
  { name: "ubuntu-22.04", flavor: "ubuntu", version: "22.04" },
  { name: "debian-13", flavor: "debian", version: "13" },
  { name: "debian-12", flavor: "debian", version: "12" },
  { name: "rocky-9", flavor: "rocky", version: "9" },
];

export const FAKE_IMAGES: RawImage[] = IMAGE_SPECS.flatMap((spec, index) =>
  (["x86", "arm"] as const).map((architecture, archIndex) => ({
    id: 160_000_000 + index * 2 + archIndex,
    type: "system" as const,
    status: "available" as const,
    name: spec.name,
    description: `${spec.flavor} ${spec.version}`,
    image_size: null,
    disk_size: 5,
    created: "2025-04-01T00:00:00Z",
    created_from: null,
    bound_to: null,
    os_flavor: spec.flavor,
    os_version: spec.version,
    rapid_deploy: true,
    protection: { delete: false },
    deprecated: null,
    deprecation: null,
    deleted: null,
    labels: {},
    architecture,
  })),
);

export function fakePricing(): RawPricing {
  return {
    currency: "EUR",
    vat_rate: VAT.toFixed(2),
    primary_ips: [
      {
        type: "ipv4",
        prices: ALL.map((name) => ({
          location: name,
          price_hourly: amount(0.5 / 730),
          price_monthly: amount(0.5),
        })),
      },
      {
        type: "ipv6",
        prices: ALL.map((name) => ({
          location: name,
          price_hourly: amount(0),
          price_monthly: amount(0),
        })),
      },
    ],
    floating_ips: [
      {
        type: "ipv4",
        prices: ALL.map((name) => ({
          location: name,
          price_monthly: amount(3),
        })),
      },
      {
        type: "ipv6",
        prices: ALL.map((name) => ({
          location: name,
          price_monthly: amount(1),
        })),
      },
    ],
    floating_ip: { price_monthly: amount(3) },
    image: { price_per_gb_month: amount(0.0143) },
    volume: { price_per_gb_month: amount(0.0572) },
    server_backup: { percentage: "20.00" },
    server_types: FAKE_SERVER_TYPES.map(({ id, name, prices }) => ({
      id,
      name,
      prices,
    })),
    load_balancer_types: LOAD_BALANCER_TYPES.map((type) => ({
      id: type.id,
      name: type.name,
      prices: ALL.map((name) => trafficPrice(name, type.monthlyNet)),
    })),
  };
}

export function findFakeLocation(name: string) {
  return FAKE_LOCATIONS.find((entry) => entry.name === name) ?? null;
}

function locationId(name: string) {
  return findFakeLocation(name)?.id ?? 0;
}

function trafficPrice(
  locationName: string,
  monthlyNet: number,
): RawTrafficPrice {
  const region = REGION[locationName] ?? { factor: 1, trafficTb: 1, perTb: 1 };
  const monthly = Math.round(monthlyNet * region.factor * 100) / 100;
  return {
    location: locationName,
    price_hourly: amount(Math.round((monthly / 730) * 10_000) / 10_000),
    price_monthly: amount(monthly),
    included_traffic: region.trafficTb * TB,
    price_per_tb_traffic: amount(region.perTb),
  };
}

// Hetzner sends amounts as strings with 10 decimals, such as "4.4900000000".
function amount(net: number) {
  return {
    net: `${net.toFixed(4)}000000`,
    gross: `${(net * (1 + VAT)).toFixed(4)}000000`,
  };
}

function location(
  id: number,
  name: string,
  description: string,
  country: string,
  city: string,
  latitude: number,
  longitude: number,
  networkZone: string,
): RawLocation {
  return {
    id,
    name,
    description,
    country,
    city,
    latitude,
    longitude,
    network_zone: networkZone,
  };
}
