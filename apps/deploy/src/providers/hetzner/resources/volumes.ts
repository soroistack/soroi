import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawVolume = CloudResponse<"/volumes">["volumes"][number];

export interface Volume {
  id: number;
  name: string;
  status: RawVolume["status"];
  sizeGb: number;
  location: string;
  // `assignee` replaces the older `server` field. It is null when the volume is detached.
  assignee: { type: string; id: number } | null;
  linuxDevice: string;
  format: string | null;
  labels: Record<string, string>;
  protection: { delete: boolean };
  createdAt: string;
}

export function toVolume(raw: RawVolume): Volume {
  return {
    id: raw.id,
    name: raw.name,
    status: raw.status,
    sizeGb: raw.size,
    location: raw.location.name,
    assignee: raw.assignee
      ? { type: raw.assignee.type, id: raw.assignee.id }
      : raw.server === null
        ? null
        : { type: "server", id: raw.server },
    linuxDevice: raw.linux_device,
    format: raw.format,
    labels: raw.labels,
    protection: raw.protection,
    createdAt: raw.created,
  };
}

export function listVolumes(
  client: CloudClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/volumes", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.volumes.map(toVolume),
  );
}

export function getVolume(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/volumes/{id}", { path: { id } });
    return toVolume(body.volume);
  });
}
