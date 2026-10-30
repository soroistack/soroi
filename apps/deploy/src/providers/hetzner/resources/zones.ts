import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { toAction } from "~/providers/hetzner/actions";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawZone = CloudResponse<"/zones">["zones"][number];
type RawRecordSet =
  CloudResponse<"/zones/{id_or_name}/rrsets">["rrsets"][number];

export type DnsRecordType = RawRecordSet["type"];

export interface DnsRecord {
  value: string;
  comment?: string;
}

export interface DnsZone {
  id: number;
  name: string;
  mode: RawZone["mode"];
  status: RawZone["status"];
  ttl: number;
  recordCount: number;
  nameservers: { assigned: string[]; delegated: string[] };
  delegationStatus: string | null;
  labels: Record<string, string>;
  protection: { delete: boolean };
  createdAt: string;
}

export interface DnsRecordSet {
  id: string;
  zoneId: number;
  name: string;
  type: DnsRecordType;
  ttl: number | null;
  records: DnsRecord[];
  labels: Record<string, string>;
}

// A zone is addressed by its numeric id or its domain name.
export type ZoneRef = number | string;

export function toDnsZone(raw: RawZone): DnsZone {
  return {
    id: raw.id,
    name: raw.name,
    mode: raw.mode,
    status: raw.status,
    ttl: raw.ttl,
    recordCount: raw.record_count,
    nameservers: {
      assigned: raw.authoritative_nameservers.assigned,
      delegated: raw.authoritative_nameservers.delegated,
    },
    delegationStatus: raw.authoritative_nameservers.delegation_status ?? null,
    labels: raw.labels,
    protection: raw.protection,
    createdAt: raw.created,
  };
}

export function toDnsRecordSet(raw: RawRecordSet): DnsRecordSet {
  return {
    id: raw.id,
    zoneId: raw.zone,
    name: raw.name,
    type: raw.type,
    ttl: raw.ttl,
    records: raw.records.map((record) =>
      record.comment === undefined
        ? { value: record.value }
        : { value: record.value, comment: record.comment },
    ),
    labels: raw.labels,
  };
}

export function listZones(
  client: CloudClient,
  filter: { labelSelector?: string; name?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/zones", {
        query: {
          ...page,
          label_selector: filter.labelSelector,
          name: filter.name,
        },
      }),
    (body) => body.zones.map(toDnsZone),
  );
}

export function getZone(client: CloudClient, zone: ZoneRef) {
  return catchNotFound(async () => {
    const body = await client.get("/zones/{id_or_name}", {
      path: { id_or_name: String(zone) },
    });
    return toDnsZone(body.zone);
  });
}

export function listRecordSets(
  client: CloudClient,
  zone: ZoneRef,
  filter: { name?: string; types?: DnsRecordType[] } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/zones/{id_or_name}/rrsets", {
        path: { id_or_name: String(zone) },
        query: { ...page, name: filter.name, type: filter.types },
      }),
    (body) => body.rrsets.map(toDnsRecordSet),
  );
}

interface RecordSetTarget {
  zone: ZoneRef;
  name: string;
  type: DnsRecordType;
}

function rrsetPath(target: RecordSetTarget) {
  return {
    id_or_name: String(target.zone),
    rr_name: target.name,
    rr_type: target.type,
  };
}

// Creates the record set when it does not exist yet.
export async function addRecords(
  client: CloudClient,
  target: RecordSetTarget,
  records: DnsRecord[],
  ttl?: number,
) {
  const body = await client.post(
    "/zones/{id_or_name}/rrsets/{rr_name}/{rr_type}/actions/add_records",
    { path: rrsetPath(target), body: { records, ttl } },
  );
  return toAction(body.action);
}

// Deletes the record set when its last record goes.
export async function removeRecords(
  client: CloudClient,
  target: RecordSetTarget,
  records: DnsRecord[],
) {
  const body = await client.post(
    "/zones/{id_or_name}/rrsets/{rr_name}/{rr_type}/actions/remove_records",
    { path: rrsetPath(target), body: { records } },
  );
  return toAction(body.action);
}

export async function setRecords(
  client: CloudClient,
  target: RecordSetTarget,
  records: DnsRecord[],
) {
  const body = await client.post(
    "/zones/{id_or_name}/rrsets/{rr_name}/{rr_type}/actions/set_records",
    { path: rrsetPath(target), body: { records } },
  );
  return toAction(body.action);
}

// Orbit creates primary zones only. Hetzner answers with the zone and a creation action.
export async function createZone(
  client: CloudClient,
  input: {
    name: string;
    ttl?: number;
    labels?: Record<string, string>;
    zonefile?: string;
  },
) {
  const body = await client.post("/zones", {
    body: {
      name: input.name,
      mode: "primary",
      ttl: input.ttl,
      labels: input.labels,
      zonefile: input.zonefile,
    },
  });
  return { zone: toDnsZone(body.zone), action: toAction(body.action) };
}

export async function deleteZone(client: CloudClient, zone: ZoneRef) {
  const body = await client.delete("/zones/{id_or_name}", {
    path: { id_or_name: String(zone) },
  });
  return toAction(body.action);
}

// The zone in BIND zonefile format.
export async function exportZonefile(client: CloudClient, zone: ZoneRef) {
  const body = await client.get("/zones/{id_or_name}/zonefile", {
    path: { id_or_name: String(zone) },
  });
  return body.zonefile;
}

// Replaces every record of the zone with the records of the zonefile.
export async function importZonefile(
  client: CloudClient,
  zone: ZoneRef,
  zonefile: string,
) {
  const body = await client.post(
    "/zones/{id_or_name}/actions/import_zonefile",
    {
      path: { id_or_name: String(zone) },
      body: { zonefile },
    },
  );
  return toAction(body.action);
}

export async function deleteRecordSet(
  client: CloudClient,
  target: RecordSetTarget,
) {
  const body = await client.delete(
    "/zones/{id_or_name}/rrsets/{rr_name}/{rr_type}",
    { path: rrsetPath(target) },
  );
  return toAction(body.action);
}

// A null TTL makes the record set use the zone's default TTL.
export async function changeRecordSetTtl(
  client: CloudClient,
  target: RecordSetTarget,
  ttl: number | null,
) {
  const body = await client.post(
    "/zones/{id_or_name}/rrsets/{rr_name}/{rr_type}/actions/change_ttl",
    { path: rrsetPath(target), body: { ttl } },
  );
  return toAction(body.action);
}
