import { z } from "zod/v4";
import { zoneNameSchema } from "~/features/dns/dns";
import { LOCATION_CODES, LOCATIONS } from "~/features/locations/locations";
import { serverNameSchema } from "~/features/servers/servers";

// Sizes before server-type codes. Each picks the cheapest shared x86 type with this much memory.
export const PROJECT_SIZES = {
  small: { label: "Small", minMemoryGb: 4, hint: "A website or one small app" },
  medium: {
    label: "Medium",
    minMemoryGb: 8,
    hint: "A busy app or a few small ones",
  },
  large: {
    label: "Large",
    minMemoryGb: 16,
    hint: "Heavy traffic or many apps",
  },
} as const;

export type ProjectSize = keyof typeof PROJECT_SIZES;
export const PROJECT_SIZE_NAMES = Object.keys(PROJECT_SIZES) as [
  ProjectSize,
  ...ProjectSize[],
];

// Extra disk sizes the simple screens offer.
export const STORAGE_SIZES_GB = [20, 50, 100, 250, 500] as const;

export const DEFAULT_LOCATION = "fsn1";

// shared: a database on the new server's shared Postgres. dedicated: a managed database server.
export const PROJECT_DATABASE_CHOICES = [
  "none",
  "shared",
  "dedicated",
] as const;
export type ProjectDatabase = (typeof PROJECT_DATABASE_CHOICES)[number];

// Room for the "-db" and "-data" suffixes of the database and the disk.
const MAX_PROJECT_NAME_LENGTH = 30;

export const setupProjectInput = z.object({
  name: serverNameSchema
    .max(
      MAX_PROJECT_NAME_LENGTH,
      `Use at most ${MAX_PROJECT_NAME_LENGTH} characters.`,
    )
    .describe(
      'Project name, e.g. "pilot-shop". The server gets this name, the database "<name>-db" and the extra disk "<name>-data".',
    ),
  size: z
    .enum(PROJECT_SIZE_NAMES)
    .default("small")
    .describe(
      "Server size. small: 4 GB RAM, medium: 8 GB, large: 16 GB. Soroi Deploy picks the cheapest shared x86 type in the location.",
    ),
  location: z
    .enum(LOCATION_CODES)
    .default(DEFAULT_LOCATION)
    .describe(
      "Location code. Pick the one nearest to the app's users, e.g. fsn1 (Germany), hel1 (Finland), ash (US east), sin (Singapore).",
    ),
  database: z
    .union([z.enum(PROJECT_DATABASE_CHOICES), z.boolean()])
    .default("none")
    // true and false come from before the shared option. true meant a dedicated database.
    .transform((value): ProjectDatabase =>
      value === true ? "dedicated" : value === false ? "none" : value,
    )
    .describe(
      'Postgres for the project. "shared" (recommended for small apps): free, the app gets its own database on a Postgres that runs on the new server, backed up with point-in-time restore, DATABASE_URL set before the first deploy; needs app. "dedicated": a managed Postgres server (small preset, paid) in a private network with the server. "none": no database. true means "dedicated", false "none".',
    ),
  domain: zoneNameSchema
    .optional()
    .describe(
      "A domain, e.g. example.com. Soroi Deploy hosts its DNS and points it and www at the server. Without buyDomain the user owns it and sets the nameservers at their registrar.",
    ),
  buyDomain: z
    .boolean()
    .default(false)
    .describe(
      "Buy the domain through Soroi Deploy first (paid once now, renews yearly, non-refundable). Check it with search_domains. The workspace's domain owner details must be saved in Soroi Deploy.",
    ),
  storageGb: z
    .number()
    .int()
    .min(10)
    .max(10_240)
    .optional()
    .describe(
      "Extra disk in GB, attached to the server and mounted under /mnt.",
    ),
  sshKeyIds: z
    .array(z.uuid())
    .min(1)
    .max(20)
    .optional()
    .describe(
      "Soroi Deploy IDs of SSH keys for the server. Default: all workspace keys.",
    ),
  app: z
    .object({
      connectionId: z
        .uuid()
        .describe("A git connection ID (GitHub App installation or GitLab)."),
      repo: z.string().trim().min(3).max(255).describe('e.g. "acme/web".'),
      branch: z.string().trim().min(1).max(255).default("main"),
      port: z
        .int()
        .min(1)
        .max(65_535)
        .optional()
        .describe("The port the app listens on. Default 3000."),
    })
    .optional()
    .describe(
      "Deploy an app from a repo on the new server. Every push to the branch deploys. With a domain, the domain and www serve the app over HTTPS.",
    ),
});

export type SetupProjectInput = z.input<typeof setupProjectInput>;

export const PROJECT_OPERATIONS = ["project.setup"] as const;

export const planProjectInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("project.setup"), input: setupProjectInput }),
]);

interface PricedType {
  name: string;
  group: string;
  architecture: string;
  memoryGb: number;
  locked: string | null;
  availableIn: string[];
  prices: { location: string; monthlyCents: number }[];
}

function priceIn(type: PricedType, location: string) {
  return type.prices.find((price) => price.location === location)?.monthlyCents;
}

// The cheapest shared x86 type with enough memory that can be ordered in the location.
export function pickServerType<T extends PricedType>(
  types: readonly T[],
  location: string,
  size: ProjectSize,
): T | null {
  const fits = types.filter(
    (type) =>
      (type.group === "shared" || type.group === "regular") &&
      type.architecture === "x86" &&
      type.locked === null &&
      type.memoryGb >= PROJECT_SIZES[size].minMemoryGb &&
      type.availableIn.includes(location) &&
      priceIn(type, location) !== undefined,
  );
  const sorted = fits.sort(
    (a, b) =>
      (priceIn(a, location) ?? 0) - (priceIn(b, location) ?? 0) ||
      a.memoryGb - b.memoryGb,
  );
  return sorted[0] ?? null;
}

// The newest Ubuntu LTS image, e.g. "ubuntu-24.04". LTS releases are April releases of even years.
export function pickUbuntuLts(
  images: readonly {
    flavor: string;
    versions: { name: string; architectures: string[] }[];
  }[],
) {
  const ubuntu = images.find((group) => group.flavor === "ubuntu");
  const lts = (ubuntu?.versions ?? [])
    .filter((version) => {
      const match = /^ubuntu-(\d{2})\.04$/.exec(version.name);
      return (
        match !== null &&
        Number(match[1]) % 2 === 0 &&
        version.architectures.includes("x86")
      );
    })
    .sort((a, b) => b.name.localeCompare(a.name, "en", { numeric: true }));
  return lts[0]?.name ?? null;
}

// Rough map of IANA time zone regions to the nearest location. Used only as the default pick.
const ZONE_LOCATIONS: [RegExp, (typeof LOCATION_CODES)[number]][] = [
  [
    /^Europe\/(Helsinki|Tallinn|Riga|Vilnius|Stockholm|Oslo|Copenhagen|Kiev|Kyiv|Moscow|Minsk)$/,
    "hel1",
  ],
  [/^Europe\//, "fsn1"],
  [/^(Africa|Atlantic)\//, "fsn1"],
  [
    /^America\/(Los_Angeles|Vancouver|Tijuana|Phoenix|Denver|Boise|Edmonton|Anchorage|Juneau)$/,
    "hil",
  ],
  [/^Pacific\/Honolulu$/, "hil"],
  [/^(America|Canada|US)\//, "ash"],
  [/^(Asia|Australia|Pacific|Indian)\//, "sin"],
];

export function nearestLocation(timeZone: string | null | undefined) {
  if (!timeZone) return DEFAULT_LOCATION;
  return (
    ZONE_LOCATIONS.find(([pattern]) => pattern.test(timeZone))?.[1] ??
    DEFAULT_LOCATION
  );
}

export function locationLabel(code: string) {
  const location = LOCATIONS.find((entry) => entry.code === code);
  return location ? `${location.city}, ${location.country}` : code;
}
