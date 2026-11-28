import type {
  Reply,
  Route,
  RouteContext,
} from "~/providers/hetzner/fake/fake-http";
import type {
  FakeEngine,
  RawRecordSet,
  RawZone,
} from "~/providers/hetzner/fake/fake-state";
import { z } from "zod/v4";
import {
  fail,
  invalidInput,
  notFound,
  ok,
} from "~/providers/hetzner/fake/fake-http";

const NAMESERVERS = [
  "hydrogen.ns.hetzner.com.",
  "oxygen.ns.hetzner.com.",
  "helium.ns.hetzner.de.",
];

const RECORD_TYPES = [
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
] as const satisfies readonly RawRecordSet["type"][];

const createBody = z.object({
  name: z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/),
  mode: z.literal("primary"),
  ttl: z.number().int().min(60).optional(),
  labels: z.record(z.string(), z.string()).optional(),
  zonefile: z.string().optional(),
});

function findZone(context: RouteContext) {
  const ref = context.params.id_or_name;
  return (
    context.engine.state.zones.find(
      (zone) => String(zone.id) === ref || zone.name === ref,
    ) ?? null
  );
}

function recount(engine: FakeEngine, zone: RawZone) {
  zone.record_count = engine.state.rrsets.filter(
    (rrset) => rrset.zone === zone.id,
  ).length;
}

function rrset(
  zone: RawZone,
  name: string,
  type: RawRecordSet["type"],
  ttl: number | null,
  values: string[],
): RawRecordSet {
  return {
    id: `${name}/${type}`,
    name,
    type,
    ttl,
    labels: {},
    protection: { change: false },
    records: values.map((value) => ({ value })),
    zone: zone.id,
  };
}

function defaultRecordSets(zone: RawZone) {
  return [
    rrset(zone, "@", "NS", null, NAMESERVERS),
    rrset(zone, "@", "SOA", null, [
      `${NAMESERVERS[0]} dns.hetzner.com. 2026010101 86400 10800 3600000 3600`,
    ]),
  ];
}

// Parses "<name> [<ttl>] [IN] <type> <value>" lines. Enough for tests and the dev console.
function parseZonefile(zone: RawZone, text: string) {
  const sets = new Map<string, RawRecordSet>();
  for (const raw of text.split("\n")) {
    const line = raw.replace(/;.*$/, "").trim();
    if (line === "" || line.startsWith("$")) continue;
    const parts = line.split(/\s+/);
    const name = parts.shift() ?? "";
    let ttl: number | null = null;
    if (/^\d+$/.test(parts[0] ?? "")) ttl = Number(parts.shift());
    if (parts[0]?.toUpperCase() === "IN") parts.shift();
    const type = RECORD_TYPES.find(
      (entry) => entry === parts[0]?.toUpperCase(),
    );
    if (!type || parts.length < 2) return null;
    const value = parts.slice(1).join(" ");
    const relative =
      name === `${zone.name}.` || name === "@"
        ? "@"
        : name.replace(new RegExp(`\\.${zone.name}\\.$`), "");
    const key = `${relative}/${type}`;
    const set = sets.get(key) ?? rrset(zone, relative, type, ttl, []);
    set.records.push({ value });
    sets.set(key, set);
  }
  return [...sets.values()];
}

function toZonefile(zone: RawZone, rrsets: RawRecordSet[]) {
  const lines = [`$ORIGIN ${zone.name}.`, `$TTL ${zone.ttl}`];
  for (const set of rrsets) {
    for (const record of set.records) {
      const ttl = set.ttl === null ? "" : ` ${set.ttl}`;
      lines.push(`${set.name}${ttl} IN ${set.type} ${record.value}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

function createZone(context: RouteContext): Reply {
  const { engine } = context;
  const parsed = createBody.safeParse(context.body);
  if (!parsed.success) return invalidInput("name", parsed.error.message);
  const input = parsed.data;
  if (engine.state.zones.some((zone) => zone.name === input.name)) {
    return fail(409, "uniqueness_error", "zone name is already used", {
      fields: [{ name: "name" }],
    });
  }
  const zone: RawZone = {
    id: engine.nextId(),
    name: input.name,
    mode: "primary",
    created: engine.isoNow(),
    labels: input.labels ?? {},
    protection: { delete: false },
    ttl: input.ttl ?? 3600,
    status: "updating",
    record_count: 0,
    authoritative_nameservers: {
      assigned: NAMESERVERS,
      delegated: [],
      delegation_last_check: null,
      delegation_status: "unknown",
    },
    registrar: "other",
  };
  const imported = input.zonefile ? parseZonefile(zone, input.zonefile) : [];
  if (imported === null) return invalidInput("zonefile", "invalid zonefile");
  engine.state.zones.push(zone);
  engine.state.rrsets.push(...defaultRecordSets(zone), ...imported);
  recount(engine, zone);
  const action = engine.startAction(
    "create_zone",
    [{ id: zone.id, type: "zone" }],
    () => {
      zone.status = "ok";
    },
  );
  return ok({ zone: structuredClone(zone), action }, 201);
}

const ttlBody = z.object({ ttl: z.number().int().min(60).nullable() });

export const zoneRoutes: Route[] = [
  { method: "POST", path: "/zones", handle: createZone },
  {
    method: "DELETE",
    path: "/zones/{id_or_name}",
    handle: (context) => {
      const { engine } = context;
      const zone = findZone(context);
      if (!zone) return notFound("zone");
      engine.state.zones = engine.state.zones.filter((entry) => entry !== zone);
      engine.state.rrsets = engine.state.rrsets.filter(
        (entry) => entry.zone !== zone.id,
      );
      const action = engine.startAction("delete_zone", [
        { id: zone.id, type: "zone" },
      ]);
      return ok({ action }, 201);
    },
  },
  {
    method: "GET",
    path: "/zones/{id_or_name}/zonefile",
    handle: (context) => {
      const zone = findZone(context);
      if (!zone) return notFound("zone");
      const sets = context.engine.state.rrsets.filter(
        (entry) => entry.zone === zone.id,
      );
      return ok({ zonefile: toZonefile(zone, sets) });
    },
  },
  {
    method: "POST",
    path: "/zones/{id_or_name}/actions/import_zonefile",
    handle: (context) => {
      const { engine } = context;
      const zone = findZone(context);
      if (!zone) return notFound("zone");
      const parsed = z.object({ zonefile: z.string() }).safeParse(context.body);
      if (!parsed.success) return invalidInput("zonefile", "missing zonefile");
      const imported = parseZonefile(zone, parsed.data.zonefile);
      if (imported === null || imported.length === 0) {
        return invalidInput("zonefile", "invalid zonefile");
      }
      const keep = (set: RawRecordSet) =>
        set.name === "@" && (set.type === "SOA" || set.type === "NS");
      engine.state.rrsets = [
        ...engine.state.rrsets.filter(
          (entry) => entry.zone !== zone.id || keep(entry),
        ),
        ...imported.filter((set) => !keep(set)),
      ];
      recount(engine, zone);
      const action = engine.startAction("import_zonefile", [
        { id: zone.id, type: "zone" },
      ]);
      return ok({ action }, 201);
    },
  },
  {
    method: "DELETE",
    path: "/zones/{id_or_name}/rrsets/{rr_name}/{rr_type}",
    handle: (context) => {
      const { engine } = context;
      const zone = findZone(context);
      if (!zone) return notFound("zone");
      const existing = engine.state.rrsets.find(
        (entry) =>
          entry.zone === zone.id &&
          entry.name === context.params.rr_name &&
          entry.type === context.params.rr_type,
      );
      if (!existing) return notFound("rrset");
      engine.state.rrsets = engine.state.rrsets.filter(
        (entry) => entry !== existing,
      );
      recount(engine, zone);
      const action = engine.startAction("delete_rrset", [
        { id: zone.id, type: "zone" },
      ]);
      return ok({ action }, 201);
    },
  },
  {
    method: "POST",
    path: "/zones/{id_or_name}/rrsets/{rr_name}/{rr_type}/actions/change_ttl",
    handle: (context) => {
      const { engine } = context;
      const zone = findZone(context);
      if (!zone) return notFound("zone");
      const parsed = ttlBody.safeParse(context.body);
      if (!parsed.success) return invalidInput("ttl", parsed.error.message);
      const existing = engine.state.rrsets.find(
        (entry) =>
          entry.zone === zone.id &&
          entry.name === context.params.rr_name &&
          entry.type === context.params.rr_type,
      );
      if (!existing) return notFound("rrset");
      existing.ttl = parsed.data.ttl;
      const action = engine.startAction("change_rrset_ttl", [
        { id: zone.id, type: "zone" },
      ]);
      return ok({ action }, 201);
    },
  },
];
