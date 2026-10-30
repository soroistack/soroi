import type { CloudDeps } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import type { Clock } from "~/providers/hetzner/clock";
import { TRPCError } from "@trpc/server";
import {
  callHetzner,
  defaultCloudDeps,
  explainHetznerError,
  finishActions,
  getResourceProvider,
  markGone,
  recordResource,
  requireWorkspaceCloud,
} from "~/features/cloud-resources/server/service";
import {
  createZoneInput,
  deleteRecordInput,
  fullRecordName,
  importZoneInput,
  normalizeRecordValues,
  setRecordInput,
  zoneInput,
} from "~/features/dns/dns";
import {
  claimZoneName,
  findOverlappingZone,
  getOwnedZone,
  readZoneRecordSets,
  releaseZoneName,
  syncZone,
} from "~/features/dns/server/service";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { hasHetznerCode } from "~/providers/hetzner/errors";

export type DnsDeps = CloudDeps & { clock?: Clock };

function taken(name: string) {
  return new TRPCError({
    code: "CONFLICT",
    message: `Orbit cannot host ${name}: it or a domain around it is already a zone in Orbit.`,
  });
}

// Refuses a domain that any workspace already hosts, or a parent or subdomain of one.
async function assertFreeDomain(db: DbOrTx, name: string) {
  if (await findOverlappingZone(db, name)) throw taken(name);
}

function recordLabel(name: string, type: string, zone: string) {
  return `${type} record ${fullRecordName(name, zone)}`;
}

function valuesOrThrow(
  type: Parameters<typeof normalizeRecordValues>[0],
  values: string[],
) {
  const result = normalizeRecordValues(type, values);
  if (!result.ok) {
    throw new TRPCError({ code: "BAD_REQUEST", message: result.message });
  }
  return result.values;
}

export function createDnsOperations(deps: DnsDeps = defaultCloudDeps) {
  async function target(db: DbOrTx, zone: { hetznerProjectId: string }) {
    const provider = await getResourceProvider(db, zone, deps);
    return { projectId: zone.hetznerProjectId, provider, clock: deps.clock };
  }

  const create = defineOperation({
    name: "zone.create",
    description:
      "Creates a DNS zone for a domain the user owns, e.g. example.com. Free. The zone serves records only after the domain's registrar points to the nameservers that get_dns_zone returns. Domains another workspace hosts are refused.",
    input: createZoneInput,
    plan: async ({ db }, input) => {
      await assertFreeDomain(db, input.name);
      return {
        summary: `Create DNS zone ${input.name}`,
        effects: [
          `Create DNS zone ${input.name} with a default TTL of ${input.ttl} seconds`,
          "Then set the nameservers at your domain's registrar to the ones Orbit shows",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "zone", id: null, label: input.name },
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      await assertFreeDomain(db, input.name);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const existing = await cloud.provider.getZone(input.name);
      if (existing) throw taken(input.name);
      let created;
      try {
        created = await cloud.provider.createZone({
          name: input.name,
          ttl: input.ttl,
          labels: cloud.labels,
        });
      } catch (error) {
        if (hasHetznerCode(error, "uniqueness_error")) throw taken(input.name);
        throw explainHetznerError(error, "Orbit could not create the zone.");
      }
      // Zones keep their real name. A prefix would change the domain.
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "zone",
        data: created.zone,
        name: created.zone.name,
      });
      await claimZoneName(db, {
        resourceId: row.id,
        workspaceId: workspace.id,
        name: created.zone.name,
      });
      const zoneTarget = {
        projectId: cloud.projectId,
        provider: cloud.provider,
        clock: deps.clock,
      };
      await finishActions(ctx, zoneTarget, [created.action]);
      await syncZone(db, cloud.provider, row);
      return {
        id: row.id,
        name: created.zone.name,
        nameservers: created.zone.nameservers.assigned,
      };
    },
  });

  const importZonefile = defineOperation({
    name: "zone.import",
    description:
      "Replaces every record of a zone with the records of a BIND zonefile. SOA and the zone's own NS records stay. Free.",
    input: importZoneInput,
    plan: async ({ db, workspace }, input) => {
      const zone = await getOwnedZone(db, workspace.id, input.zoneId);
      const current = (await readZoneRecordSets(db, zone.id)) ?? [];
      const lines = input.zonefile
        .split("\n")
        .filter((line) => /\bIN\s+[A-Z]+\b/i.test(line.replace(/;.*$/, "")));
      return {
        summary: `Import a zonefile into ${zone.data.name}`,
        effects: [
          `Replace the ${current.length} record sets of ${zone.data.name} with ${lines.length} records from the zonefile`,
          "Records that are not in the zonefile are deleted",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: { type: "zone", id: zone.id, label: zone.data.name },
      };
    },
    execute: async (ctx, input) => {
      const zone = await getOwnedZone(ctx.db, ctx.workspace.id, input.zoneId);
      const cloud = await target(ctx.db, zone);
      const action = await callHetzner(
        "Orbit could not import the zonefile.",
        () =>
          cloud.provider.importZonefile(Number(zone.hetznerId), input.zonefile),
      );
      await finishActions(ctx, cloud, [action]);
      const sets = await syncZone(ctx.db, cloud.provider, zone);
      return { id: zone.id, recordSets: sets.length };
    },
  });

  const remove = defineOperation({
    name: "zone.delete",
    description:
      "Deletes a DNS zone and all its records. The domain stops resolving while the registrar still points to Orbit's nameservers.",
    input: zoneInput,
    plan: async ({ db, workspace }, input) => {
      const zone = await getOwnedZone(db, workspace.id, input.zoneId);
      return {
        summary: `Delete DNS zone ${zone.data.name}`,
        effects: [
          `Delete DNS zone ${zone.data.name} and its ${zone.data.recordCount} record sets`,
          `${zone.data.name} stops resolving until another DNS host serves it`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: { type: "zone", id: zone.id, label: zone.data.name },
      };
    },
    execute: async (ctx, input) => {
      const zone = await getOwnedZone(ctx.db, ctx.workspace.id, input.zoneId);
      const cloud = await target(ctx.db, zone);
      try {
        const action = await cloud.provider.deleteZone(Number(zone.hetznerId));
        await finishActions(ctx, cloud, [action]);
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) {
          throw explainHetznerError(error, "Orbit could not delete the zone.");
        }
      }
      await markGone(ctx.db, zone.id);
      await releaseZoneName(ctx.db, zone.id);
      return { id: zone.id, name: zone.data.name };
    },
  });

  const setRecord = defineOperation({
    name: "dns_record.set",
    description:
      'Creates or replaces one record set of a zone: all values of one name and type, e.g. name "www", type A, values ["192.0.2.1"]. Use "@" for the domain itself. Free.',
    input: setRecordInput,
    plan: async ({ db, workspace }, input) => {
      const zone = await getOwnedZone(db, workspace.id, input.zoneId);
      const values = valuesOrThrow(input.type, input.values);
      const sets = (await readZoneRecordSets(db, zone.id)) ?? [];
      const existing = sets.find(
        (set) => set.name === input.name && set.type === input.type,
      );
      const clash = sets.find(
        (set) =>
          set.name === input.name &&
          set.type !== input.type &&
          (input.type === "CNAME" || set.type === "CNAME"),
      );
      if (clash) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `${fullRecordName(input.name, zone.data.name)} has a ${clash.type} record. A CNAME cannot share its name with other records.`,
        });
      }
      const label = recordLabel(input.name, input.type, zone.data.name);
      const ttl =
        input.ttl === null ? "the zone's default TTL" : `TTL ${input.ttl} s`;
      return {
        summary: existing ? `Update ${label}` : `Add ${label}`,
        effects: [
          `${existing ? "Set" : "Add"} ${label} to ${values.join(", ")} with ${ttl}`,
          ...(existing
            ? [
                `It replaces ${existing.records.map((record) => record.value).join(", ")}`,
              ]
            : []),
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "zone", id: zone.id, label: zone.data.name },
      };
    },
    execute: async (ctx, input) => {
      const zone = await getOwnedZone(ctx.db, ctx.workspace.id, input.zoneId);
      const values = valuesOrThrow(input.type, input.values);
      const cloud = await target(ctx.db, zone);
      const rrset = {
        zone: Number(zone.hetznerId),
        name: input.name,
        type: input.type,
      };
      const records = values.map((value) => ({ value }));
      const current = await cloud.provider.listRecordSets(rrset.zone, {
        name: input.name,
        types: [input.type],
      });
      const existing = current.find(
        (set) => set.name === input.name && set.type === input.type,
      );
      const actions = [];
      if (existing) {
        actions.push(
          await callHetzner("Orbit could not change the record.", () =>
            cloud.provider.setRecords(rrset, records),
          ),
        );
        if (existing.ttl !== input.ttl) {
          actions.push(
            await callHetzner("Orbit could not change the TTL.", () =>
              cloud.provider.changeRecordSetTtl(rrset, input.ttl),
            ),
          );
        }
      } else {
        actions.push(
          await callHetzner("Orbit could not add the record.", () =>
            cloud.provider.addRecords(rrset, records, input.ttl ?? undefined),
          ),
        );
      }
      await finishActions(ctx, cloud, actions);
      await syncZone(ctx.db, cloud.provider, zone);
      return { zoneId: zone.id, name: input.name, type: input.type, values };
    },
  });

  const deleteRecord = defineOperation({
    name: "dns_record.delete",
    description:
      "Deletes one record set of a zone: every value of one name and type. SOA records and the zone's own NS records cannot be deleted.",
    input: deleteRecordInput,
    plan: async ({ db, workspace }, input) => {
      const zone = await getOwnedZone(db, workspace.id, input.zoneId);
      const sets = (await readZoneRecordSets(db, zone.id)) ?? [];
      const existing = sets.find(
        (set) => set.name === input.name && set.type === input.type,
      );
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Record not found.",
        });
      }
      if (input.name === "@" && input.type === "NS") {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "The zone's own NS records stay. The zone needs them.",
        });
      }
      const label = recordLabel(input.name, input.type, zone.data.name);
      return {
        summary: `Delete ${label}`,
        effects: [
          `Delete ${label} (${existing.records.map((record) => record.value).join(", ")})`,
          `${fullRecordName(input.name, zone.data.name)} stops answering ${input.type} queries`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: { type: "zone", id: zone.id, label: zone.data.name },
      };
    },
    execute: async (ctx, input) => {
      const zone = await getOwnedZone(ctx.db, ctx.workspace.id, input.zoneId);
      const cloud = await target(ctx.db, zone);
      try {
        const action = await cloud.provider.deleteRecordSet({
          zone: Number(zone.hetznerId),
          name: input.name,
          type: input.type,
        });
        await finishActions(ctx, cloud, [action]);
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) {
          throw explainHetznerError(
            error,
            "Orbit could not delete the record.",
          );
        }
      }
      await syncZone(ctx.db, cloud.provider, zone);
      return { zoneId: zone.id, name: input.name, type: input.type };
    },
  });

  return { create, importZonefile, remove, setRecord, deleteRecord };
}

export const dnsOperations = createDnsOperations();
