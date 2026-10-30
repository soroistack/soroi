import type {
  CloudDeps,
  CloudResourceRow,
} from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  defaultCloudDeps,
  getResource,
  getResourceProvider,
  listResources,
  updateResourceData,
} from "~/features/cloud-resources/server/service";

type CertificateRow = CloudResourceRow<"certificate">;

export function certificateNotFound() {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "Certificate not found.",
  });
}

export async function getOwnedCertificate(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await getResource(db, workspaceId, "certificate", id);
  if (!row) throw certificateNotFound();
  return row;
}

// The workspace's load balancers whose HTTPS services use the certificate.
export async function loadBalancersUsing(
  db: DbOrTx,
  workspaceId: string,
  certificate: { hetznerProjectId: string; hetznerId: string },
) {
  const loadBalancers = await listResources(db, workspaceId, "load_balancer");
  const id = Number(certificate.hetznerId);
  return loadBalancers
    .filter(
      (lb) =>
        lb.hetznerProjectId === certificate.hetznerProjectId &&
        lb.data.services.some((service) =>
          service.http?.certificateIds.includes(id),
        ),
    )
    .map((lb) => ({ id: lb.id, name: lb.name }));
}

export type CertificateStatus = "issuing" | "ready" | "failed" | "expired";

export function certificateStatusOf(
  data: CertificateRow["data"],
  now = new Date(),
): CertificateStatus {
  if (data.issuance === "failed") return "failed";
  if (data.type === "managed" && data.issuance !== "completed")
    return "issuing";
  if (data.notValidAfter && new Date(data.notValidAfter) < now)
    return "expired";
  return "ready";
}

export async function listCertificates(db: DbOrTx, workspaceId: string) {
  const [certificates, loadBalancers] = await Promise.all([
    listResources(db, workspaceId, "certificate"),
    listResources(db, workspaceId, "load_balancer"),
  ]);
  return certificates.map((row) => {
    const id = Number(row.hetznerId);
    return {
      id: row.id,
      name: row.name,
      type: row.data.type,
      domainNames: row.data.domainNames,
      status: certificateStatusOf(row.data),
      error: row.data.error,
      notValidAfter: row.data.notValidAfter,
      fingerprint: row.data.fingerprint,
      usedBy: loadBalancers
        .filter(
          (lb) =>
            lb.hetznerProjectId === row.hetznerProjectId &&
            lb.data.services.some((service) =>
              service.http?.certificateIds.includes(id),
            ),
        )
        .map((lb) => ({ id: lb.id, name: lb.name })),
      createdAt: row.createdAt,
    };
  });
}

// Reads certificates that are still being issued again. The mirror sync would catch up later.
export async function refreshIssuingCertificates(
  db: DbOrTx,
  workspaceId: string,
  deps: CloudDeps = defaultCloudDeps,
) {
  const rows = await listResources(db, workspaceId, "certificate");
  const issuing = rows.filter(
    (row) => certificateStatusOf(row.data) === "issuing",
  );
  for (const row of issuing) {
    const provider = await getResourceProvider(db, row, deps);
    const fresh = await provider.getCertificate(Number(row.hetznerId));
    if (fresh) {
      await updateResourceData(db, {
        id: row.id,
        kind: "certificate",
        data: fresh,
      });
    }
  }
  return { refreshed: issuing.length };
}
