import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawCertificate = CloudResponse<"/certificates">["certificates"][number];

export interface Certificate {
  id: number;
  name: string;
  type: NonNullable<RawCertificate["type"]>;
  domainNames: string[];
  notValidBefore: string | null;
  notValidAfter: string | null;
  fingerprint: string | null;
  issuance: NonNullable<
    NonNullable<RawCertificate["status"]>["issuance"]
  > | null;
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
