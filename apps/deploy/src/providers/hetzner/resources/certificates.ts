import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { toAction } from "~/providers/hetzner/actions";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawCertificate = CloudResponse<"/certificates">["certificates"][number];
type RawStatus = NonNullable<RawCertificate["status"]>;

export interface Certificate {
  id: number;
  name: string;
  type: NonNullable<RawCertificate["type"]>;
  domainNames: string[];
  notValidBefore: string | null;
  notValidAfter: string | null;
  fingerprint: string | null;
  issuance: NonNullable<RawStatus["issuance"]> | null;
  renewal: NonNullable<RawStatus["renewal"]> | null;
  error: string | null;
  // Hetzner resources that use the certificate, e.g. load balancers.
  usedBy: { type: string; id: number }[];
  labels: Record<string, string>;
  createdAt: string;
}

export function toCertificate(raw: RawCertificate): Certificate {
  return {
    id: raw.id,
    name: raw.name,
    type: raw.type ?? "uploaded",
    domainNames: raw.domain_names,
    notValidBefore: raw.not_valid_before,
    notValidAfter: raw.not_valid_after,
    fingerprint: raw.fingerprint,
    issuance: raw.status?.issuance ?? null,
    renewal: raw.status?.renewal ?? null,
    error: raw.status?.error?.message ?? null,
    usedBy: raw.used_by.map((entry) => ({ type: entry.type, id: entry.id })),
    labels: raw.labels,
    createdAt: raw.created,
  };
}

export function listCertificates(
  client: CloudClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/certificates", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.certificates.map(toCertificate),
  );
}

export function getCertificate(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/certificates/{id}", { path: { id } });
    return toCertificate(body.certificate);
  });
}

export type CreateCertificateInput = {
  name: string;
  labels?: Record<string, string>;
} & (
  | { type: "managed"; domainNames: string[] }
  // The private key goes to Hetzner only. Callers must not store it.
  | { type: "uploaded"; certificate: string; privateKey: string }
);

// A managed certificate comes back with an issuance action. An uploaded one has no action.
export async function createCertificate(
  client: CloudClient,
  input: CreateCertificateInput,
) {
  const body = await client.post("/certificates", {
    body:
      input.type === "managed"
        ? {
            name: input.name,
            labels: input.labels,
            type: "managed",
            domain_names: input.domainNames,
          }
        : {
            name: input.name,
            labels: input.labels,
            type: "uploaded",
            certificate: input.certificate,
            private_key: input.privateKey,
          },
  });
  return {
    certificate: toCertificate(body.certificate),
    action: body.action ? toAction(body.action) : null,
  };
}

export async function deleteCertificate(client: CloudClient, id: number) {
  await client.delete("/certificates/{id}", { path: { id } });
}
