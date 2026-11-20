import { createHash } from "node:crypto";
import type {
  Reply,
  Route,
  RouteContext,
} from "~/providers/hetzner/fake/fake-http";
import type {
  FakeState,
  RawRecordSet,
} from "~/providers/hetzner/fake/fake-state";
import { z } from "zod/v4";
import {
  FAKE_IMAGES,
  FAKE_LOCATIONS,
  fakePricing,
  fakeServerTypes,
} from "~/providers/hetzner/fake/catalog";
import {
  fail,
  filterListed,
  invalidInput,
  notFound,
  numericParam,
  ok,
  paginate,
} from "~/providers/hetzner/fake/fake-http";

type ListedKey = {
  [K in keyof FakeState]: FakeState[K] extends readonly { id: number }[]
    ? K
    : never;
}[keyof FakeState];

// GET /<path> lists and GET /<path>/{id} reads one item from a state collection.
function listAndGet(
  path: string,
  bodyKey: string,
  singular: string,
  collection: (
    context: RouteContext,
  ) => { id: number; name?: string | null; labels?: Record<string, string> }[],
): Route[] {
  return [
    {
      method: "GET",
      path,
      handle: (context) =>
        paginate(
          bodyKey,
          filterListed(collection(context), context.query),
          context.query,
        ),
    },
    {
      method: "GET",
      path: `${path}/{id}`,
      handle: (context) => {
        const id = numericParam(context, "id");
        const item = collection(context).find((entry) => entry.id === id);
        return item
          ? ok({ [singular]: structuredClone(item) })
          : notFound(singular);
      },
    },
  ];
}

function stateList(key: ListedKey) {
  return (context: RouteContext) => context.engine.state[key];
}

const recordsBody = z.object({
  ttl: z.number().nullable().optional(),
  records: z.array(
    z.object({ value: z.string(), comment: z.string().optional() }),
  ),
});

const RRSET_ACTIONS = ["add_records", "remove_records", "set_records"] as const;

export const resourceRoutes: Route[] = [
  {
    method: "GET",
    path: "/datacenters",
    handle: () =>
      fail(410, "deprecated_api_endpoint", "API functionality was removed", {
        announcement: "https://docs.hetzner.cloud/changelog",
      }),
  },
  ...listAndGet("/locations", "locations", "location", () => FAKE_LOCATIONS),
  ...listAndGet("/server_types", "server_types", "server_type", ({ engine }) =>
    fakeServerTypes(engine.state.serverTypeStock),
  ),
  {
    method: "GET",
    path: "/images",
    handle: ({ engine, query }) => {
      const types = query.getAll("type");
      const architecture = query.get("architecture");
      const all = [...FAKE_IMAGES, ...engine.state.images];
      const images = filterListed(all, query).filter(
        (image) =>
          (types.length === 0 || types.includes(image.type)) &&
          (architecture === null || image.architecture === architecture),
      );
      return paginate("images", images, query);
    },
  },
  {
    method: "GET",
    path: "/images/{id}",
    handle: (context) => {
      const id = numericParam(context, "id");
      const image = [...FAKE_IMAGES, ...context.engine.state.images].find(
        (entry) => entry.id === id,
      );
      return image ? ok({ image: structuredClone(image) }) : notFound("image");
    },
  },
  {
    method: "GET",
    path: "/pricing",
    handle: () => ok({ pricing: fakePricing() }),
  },
  {
    method: "GET",
    path: "/actions",
    handle: ({ engine, query }) => {
      const ids = query.getAll("id").map(Number);
      if (ids.length === 0)
        return invalidInput("id", "at least one id is required");
      const actions = engine.findActions(ids);
      return ok({
        actions,
        meta: {
          pagination: {
            page: 1,
            per_page: actions.length,
            previous_page: null,
            next_page: null,
            last_page: 1,
            total_entries: actions.length,
          },
        },
      });
    },
  },
  ...listAndGet("/ssh_keys", "ssh_keys", "ssh_key", stateList("sshKeys")),
  {
    method: "POST",
    path: "/ssh_keys",
    handle: ({ engine, body }) => {
      const parsed = z
        .object({
          name: z.string().min(1),
          public_key: z.string().min(1),
          labels: z.record(z.string(), z.string()).optional(),
        })
        .safeParse(body);
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      const { name, public_key, labels } = parsed.data;
      const fingerprint = (
        createHash("md5").update(public_key).digest("hex").match(/../g) ?? []
      ).join(":");
      if (
        engine.state.sshKeys.some(
          (key) => key.name === name || key.fingerprint === fingerprint,
        )
      ) {
        return fail(
          409,
          "uniqueness_error",
          "SSH key with the same name or fingerprint already exists",
          {
            fields: [{ name: "public_key" }],
          },
        );
      }
      const sshKey = {
        id: engine.nextId(),
        name,
        fingerprint,
        public_key,
        labels: labels ?? {},
        created: engine.isoNow(),
      };
      engine.state.sshKeys.push(sshKey);
      return ok({ ssh_key: structuredClone(sshKey) }, 201);
    },
  },
  {
    method: "DELETE",
    path: "/ssh_keys/{id}",
    handle: (context) => {
      const id = numericParam(context, "id");
      const { state } = context.engine;
      if (!state.sshKeys.some((key) => key.id === id))
        return notFound("ssh_key");
      state.sshKeys = state.sshKeys.filter((key) => key.id !== id);
      return { status: 204 };
    },
  },
  ...listAndGet("/volumes", "volumes", "volume", stateList("volumes")),
  ...listAndGet("/networks", "networks", "network", stateList("networks")),
  ...listAndGet("/firewalls", "firewalls", "firewall", stateList("firewalls")),
  {
    method: "POST",
    path: "/firewalls",
    handle: ({ engine, body }) => {
      const parsed = z
        .object({
          name: z.string().min(1),
          labels: z.record(z.string(), z.string()).optional(),
          rules: z
            .array(
              z.object({
                direction: z.enum(["in", "out"]),
                protocol: z.enum(["tcp", "udp", "icmp", "esp", "gre"]),
                port: z.string().optional(),
                source_ips: z.array(z.string()).optional(),
                destination_ips: z.array(z.string()).optional(),
                description: z.string().nullable().optional(),
              }),
            )
            .optional(),
        })
        .safeParse(body);
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      const { name, labels, rules } = parsed.data;
      if (engine.state.firewalls.some((firewall) => firewall.name === name)) {
        return fail(409, "uniqueness_error", "firewall name is already used", {
          fields: [{ name: "name" }],
        });
      }
      const firewall = {
        id: engine.nextId(),
        name,
        labels: labels ?? {},
        created: engine.isoNow(),
        rules: (rules ?? []).map((rule) => ({
          direction: rule.direction,
          protocol: rule.protocol,
          port: rule.port ?? null,
          source_ips: rule.source_ips ?? [],
          destination_ips: rule.destination_ips ?? [],
          description: rule.description ?? null,
        })),
        applied_to: [],
      };
      engine.state.firewalls.push(firewall);
      return ok({ firewall: structuredClone(firewall), actions: [] }, 201);
    },
  },
  ...listAndGet(
    "/primary_ips",
    "primary_ips",
    "primary_ip",
    stateList("primaryIps"),
  ),
  ...listAndGet(
    "/floating_ips",
    "floating_ips",
    "floating_ip",
    stateList("floatingIps"),
  ),
  ...listAndGet(
    "/load_balancers",
    "load_balancers",
    "load_balancer",
    stateList("loadBalancers"),
  ),
  ...listAndGet(
    "/certificates",
    "certificates",
    "certificate",
    stateList("certificates"),
  ),
  ...listAndGet(
    "/placement_groups",
    "placement_groups",
    "placement_group",
    stateList("placementGroups"),
  ),
  ...listAndGet(
    "/storage_boxes",
    "storage_boxes",
    "storage_box",
    stateList("storageBoxes"),
  ),
  {
    method: "GET",
    path: "/zones",
    handle: ({ engine, query }) =>
      paginate("zones", filterListed(engine.state.zones, query), query),
  },
  {
    method: "GET",
    path: "/zones/{id_or_name}",
    handle: (context) => {
      const zone = findZone(context);
      return zone ? ok({ zone: structuredClone(zone) }) : notFound("zone");
    },
  },
  {
    method: "GET",
    path: "/zones/{id_or_name}/rrsets",
    handle: (context) => {
      const zone = findZone(context);
      if (!zone) return notFound("zone");
      const types = context.query.getAll("type");
      const rrsets = filterListed(
        context.engine.state.rrsets.filter((rrset) => rrset.zone === zone.id),
        context.query,
      ).filter((rrset) => types.length === 0 || types.includes(rrset.type));
      return paginate("rrsets", rrsets, context.query);
    },
  },
  ...RRSET_ACTIONS.map((command): Route => ({
    method: "POST",
    path: `/zones/{id_or_name}/rrsets/{rr_name}/{rr_type}/actions/${command}`,
    handle: (context) => changeRecords(context, command),
  })),
];

function findZone(context: RouteContext) {
  const ref = context.params.id_or_name;
  return (
    context.engine.state.zones.find(
      (zone) => String(zone.id) === ref || zone.name === ref,
    ) ?? null
  );
}

function changeRecords(
  context: RouteContext,
  command: (typeof RRSET_ACTIONS)[number],
): Reply {
  const { engine } = context;
  const zone = findZone(context);
  if (!zone) return notFound("zone");
  const parsed = recordsBody.safeParse(context.body);
  if (!parsed.success) return invalidInput("records", parsed.error.message);
  const name = context.params.rr_name ?? "";
  const type = context.params.rr_type ?? "";
  const rrsetType = RRSET_TYPES.find((entry) => entry === type);
  if (!rrsetType) return invalidInput("rr_type", "unsupported record type");

  const existing = engine.state.rrsets.find(
    (rrset) =>
      rrset.zone === zone.id && rrset.name === name && rrset.type === type,
  );
  if (!existing && command !== "add_records") return notFound("rrset");

  const rrset: RawRecordSet = existing ?? {
    id: `${name}/${type}`,
    name,
    type: rrsetType,
    ttl: parsed.data.ttl ?? null,
    labels: {},
    protection: { change: false },
    records: [],
    zone: zone.id,
  };
  if (!existing) engine.state.rrsets.push(rrset);

  const values = parsed.data.records;
  if (command === "add_records") {
    rrset.records.push(
      ...values.filter(
        (record) =>
          !rrset.records.some((entry) => entry.value === record.value),
      ),
    );
  } else if (command === "remove_records") {
    rrset.records = rrset.records.filter(
      (entry) => !values.some((record) => record.value === entry.value),
    );
  } else {
    rrset.records = values;
  }
  if (rrset.records.length === 0) {
    engine.state.rrsets = engine.state.rrsets.filter(
      (entry) => entry !== rrset,
    );
  }
  zone.record_count = engine.state.rrsets.filter(
    (entry) => entry.zone === zone.id,
  ).length;

  const action = engine.startAction(command, [{ id: zone.id, type: "zone" }]);
  return ok({ action }, 201);
}

const RRSET_TYPES: RawRecordSet["type"][] = [
  "A",
  "AAAA",
  "CAA",
  "CNAME",
  "DS",
  "HINFO",
  "HTTPS",
  "MX",
  "NS",
  "PTR",
  "RP",
  "SOA",
  "SRV",
  "SVCB",
  "TLSA",
  "TXT",
];
