import type { CloudDeps } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  certificateInput,
  createManagedCertificateInput,
  uploadCertificateInput,
  zoneForDomain,
} from "~/features/certificates/certificates";
import {
  parseCertificatePem,
  privateKeyMatches,
} from "~/features/certificates/server/pem";
import { takePrivateKey } from "~/features/certificates/server/private-key-stash";
import {
  getOwnedCertificate,
  loadBalancersUsing,
} from "~/features/certificates/server/service";
import {
  callHetzner,
  defaultCloudDeps,
  explainHetznerError,
  getResourceProvider,
  listResources,
  markGone,
  recordResource,
  requireWorkspaceCloud,
} from "~/features/cloud-resources/server/service";
import { listWorkspaceZoneNames } from "~/features/dns/server/service";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { hasHetznerCode } from "~/providers/hetzner/errors";

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

async function assertNewName(db: DbOrTx, workspaceId: string, name: string) {
  const rows = await listResources(db, workspaceId, "certificate");
  if (rows.some((row) => row.name === name)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `A certificate named "${name}" already exists. Choose another name.`,
    });
  }
}

// Let's Encrypt proves domain control through DNS, so each domain must be in a zone of this workspace.
async function assertDomainsInZones(
  db: DbOrTx,
  workspaceId: string,
  domains: string[],
) {
  const zones = await listWorkspaceZoneNames(db, workspaceId);
  const outside = domains.filter((domain) => !zoneForDomain(domain, zones));
  if (outside.length > 0) {
    throw refuse(
      `${outside.join(", ")} ${outside.length === 1 ? "is" : "are"} not in a DNS zone of this workspace. Create the zone first.`,
    );
  }
}

function parsedOrThrow(pem: string) {
  const parsed = parseCertificatePem(pem);
  if (!parsed.ok)
    throw new TRPCError({ code: "BAD_REQUEST", message: parsed.reason });
  if (parsed.certificate.notValidAfter < new Date()) {
    throw refuse("This certificate has expired. Upload a valid one.");
  }
  return parsed.certificate;
}

export function createCertificateOperations(
  deps: CloudDeps = defaultCloudDeps,
) {
  const createManaged = defineOperation({
    name: "certificate.create",
    description:
      "Requests a free Let's Encrypt certificate for one or more domains, e.g. example.com and *.example.com. Each domain must be in a DNS zone of this workspace whose nameservers are delegated. Issuance takes a few minutes. Free.",
    input: createManagedCertificateInput,
    plan: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, input.name);
      await assertDomainsInZones(db, workspace.id, input.domainNames);
      return {
        summary: `Request certificate "${input.name}"`,
        effects: [
          `Request a Let's Encrypt certificate for ${input.domainNames.join(", ")}`,
          "Soroi Deploy adds the DNS challenge records to your zones. Issuance fails while a zone is not delegated",
          "It renews automatically before it expires",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "certificate", id: null, label: input.name },
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      await assertNewName(db, workspace.id, input.name);
      await assertDomainsInZones(db, workspace.id, input.domainNames);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const created = await callHetzner(
        "Soroi Deploy could not request the certificate.",
        () =>
          cloud.provider.createCertificate({
            type: "managed",
            name: cloud.toHetznerName(input.name),
            domainNames: input.domainNames,
            labels: cloud.labels,
          }),
      );
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "certificate",
        data: created.certificate,
        name: input.name,
      });
      // Issuance can take minutes. The action is tracked and the mirror catches up.
      if (created.action) {
        await ctx.trackActions(cloud.projectId, [
          { id: created.action.id, command: created.action.command },
        ]);
      }
      return { id: row.id, name: row.name, domainNames: input.domainNames };
    },
  });

  const upload = defineOperation({
    name: "certificate.upload",
    description:
      "Uploads a certificate with its private key from the Soroi Deploy UI. Agents cannot use it: the private key never passes through agents and Soroi Deploy never stores it.",
    input: uploadCertificateInput,
    plan: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, input.name);
      const parsed = parsedOrThrow(input.certificate);
      return {
        summary: `Upload certificate "${input.name}"`,
        effects: [
          `Upload a certificate for ${parsed.domains.join(", ") || "no domain names"}, valid until ${parsed.notValidAfter.toISOString().slice(0, 10)}`,
          "The private key goes to the cloud only. Soroi Deploy does not keep it",
          "Upload a new certificate before this one expires. Soroi Deploy does not renew uploaded certificates",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "certificate", id: null, label: input.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      const privateKey = takePrivateKey(input.privateKeyRef);
      if (!privateKey) {
        throw refuse(
          "The private key is gone. Upload the certificate again in Soroi Deploy.",
        );
      }
      await assertNewName(db, workspace.id, input.name);
      const parsed = parsedOrThrow(input.certificate);
      if (!privateKeyMatches(input.certificate, privateKey)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "The private key does not belong to this certificate.",
        });
      }
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const created = await callHetzner(
        "Soroi Deploy could not upload the certificate.",
        () =>
          cloud.provider.createCertificate({
            type: "uploaded",
            name: cloud.toHetznerName(input.name),
            certificate: input.certificate,
            privateKey,
            labels: cloud.labels,
          }),
      );
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "certificate",
        data: created.certificate,
        name: input.name,
      });
      return { id: row.id, name: row.name, domainNames: parsed.domains };
    },
  });

  const remove = defineOperation({
    name: "certificate.delete",
    description:
      "Deletes a certificate. Refused while an HTTPS service of a load balancer uses it.",
    input: certificateInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedCertificate(
        db,
        workspace.id,
        input.certificateId,
      );
      const users = await loadBalancersUsing(db, workspace.id, row);
      if (users.length > 0 || row.data.usedBy.length > 0) {
        const names = users.map((lb) => `"${lb.name}"`).join(", ");
        throw refuse(
          `Certificate "${row.name}" is in use${names ? ` by load balancer ${names}` : ""}. Remove it from the HTTPS services first.`,
        );
      }
      return {
        summary: `Delete certificate "${row.name}"`,
        effects: [
          `Delete certificate "${row.name}" for ${row.data.domainNames.join(", ")}`,
          row.data.type === "managed"
            ? "A new certificate needs a new Let's Encrypt request"
            : "To use it again, upload the certificate and its private key again",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: { type: "certificate", id: row.id, label: row.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      const row = await getOwnedCertificate(
        db,
        workspace.id,
        input.certificateId,
      );
      if ((await loadBalancersUsing(db, workspace.id, row)).length > 0) {
        throw refuse(`Certificate "${row.name}" is in use by a load balancer.`);
      }
      const provider = await getResourceProvider(db, row, deps);
      try {
        await provider.deleteCertificate(Number(row.hetznerId));
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) {
          throw explainHetznerError(
            error,
            "Soroi Deploy could not delete the certificate.",
          );
        }
      }
      await markGone(db, row.id);
      return { id: row.id, name: row.name };
    },
  });

  return { createManaged, upload, remove };
}

export const certificateOperations = createCertificateOperations();
