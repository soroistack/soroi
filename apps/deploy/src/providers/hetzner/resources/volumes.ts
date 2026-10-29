import type { Action } from "~/providers/hetzner/actions";
import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { toAction } from "~/providers/hetzner/actions";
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

export const VOLUME_FORMATS = ["ext4", "xfs"] as const;

export type VolumeFormat = (typeof VOLUME_FORMATS)[number];

export interface CreateVolumeInput {
  name: string;
  sizeGb: number;
  location: string;
  // Hetzner formats the volume when set. Without it the volume is raw.
  format?: VolumeFormat;
  // Attaches the volume to this server right after create.
  serverId?: number;
  automount?: boolean;
  labels?: Record<string, string>;
}

export interface CreatedVolume {
  volume: Volume;
  action: Action;
  // The attach action, when the input named a server.
  nextActions: Action[];
}

export async function createVolume(
  client: CloudClient,
  input: CreateVolumeInput,
): Promise<CreatedVolume> {
  const attach = input.serverId !== undefined;
  const body = await client.post("/volumes", {
    body: {
      name: input.name,
      size: input.sizeGb,
      // Hetzner refuses location together with a server. The server sets the location.
      location: attach ? undefined : input.location,
      format: input.format,
      labels: input.labels,
      assignee:
        input.serverId === undefined
          ? undefined
          : { id: input.serverId, type: "server" },
      automount: attach ? (input.automount ?? false) : undefined,
    },
  });
  return {
    volume: toVolume(body.volume),
    action: toAction(body.action),
    nextActions: body.next_actions.map(toAction),
  };
}

export async function updateVolume(
  client: CloudClient,
  id: number,
  changes: { name?: string; labels?: Record<string, string> },
) {
  const body = await client.put("/volumes/{id}", {
    path: { id },
    body: changes,
  });
  return toVolume(body.volume);
}

export async function deleteVolume(client: CloudClient, id: number) {
  await client.delete("/volumes/{id}", { path: { id } });
}

export async function attachVolume(
  client: CloudClient,
  id: number,
  input: { serverId: number; automount?: boolean },
) {
  const body = await client.post("/volumes/{id}/actions/attach", {
    path: { id },
    body: {
      assignee: { id: input.serverId, type: "server" },
      automount: input.automount ?? false,
    },
  });
  return toAction(body.action);
}

export async function detachVolume(client: CloudClient, id: number) {
  const body = await client.post("/volumes/{id}/actions/detach", {
    path: { id },
  });
  return toAction(body.action);
}

// Hetzner volumes only grow.
export async function resizeVolume(
  client: CloudClient,
  id: number,
  sizeGb: number,
) {
  const body = await client.post("/volumes/{id}/actions/resize", {
    path: { id },
    body: { size: sizeGb },
  });
  return toAction(body.action);
}
