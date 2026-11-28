import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawSshKey = CloudResponse<"/ssh_keys">["ssh_keys"][number];

export interface SshKey {
  id: number;
  name: string;
  fingerprint: string;
  publicKey: string;
  labels: Record<string, string>;
  createdAt: string;
}

export function toSshKey(raw: RawSshKey): SshKey {
  return {
    id: raw.id,
    name: raw.name,
    fingerprint: raw.fingerprint,
    publicKey: raw.public_key,
    labels: raw.labels,
    createdAt: raw.created,
  };
}

export function listSshKeys(
  client: CloudClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/ssh_keys", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.ssh_keys.map(toSshKey),
  );
}

export function getSshKey(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/ssh_keys/{id}", { path: { id } });
    return toSshKey(body.ssh_key);
  });
}

export async function createSshKey(
  client: CloudClient,
  input: { name: string; publicKey: string; labels?: Record<string, string> },
) {
  const body = await client.post("/ssh_keys", {
    body: {
      name: input.name,
      public_key: input.publicKey,
      labels: input.labels,
    },
  });
  return toSshKey(body.ssh_key);
}

export async function deleteSshKey(client: CloudClient, id: number) {
  await client.delete("/ssh_keys/{id}", { path: { id } });
}
