import type {
  StorageBoxClient,
  StorageBoxResponse,
} from "~/providers/hetzner/client";
import type { Deprecation } from "~/providers/hetzner/resources/deprecation";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";
import { toDeprecation } from "~/providers/hetzner/resources/deprecation";

type RawStorageBox =
  StorageBoxResponse<"/storage_boxes">["storage_boxes"][number];

export interface StorageBox {
  id: number;
  name: string;
  status: RawStorageBox["status"];
  type: { name: string; sizeBytes: number; deprecation: Deprecation | null };
  location: string;
  username: string | null;
  server: string | null;
  access: {
    reachableExternally: boolean;
    samba: boolean;
    ssh: boolean;
    webdav: boolean;
    zfs: boolean;
  };
  usage: { totalBytes: number; dataBytes: number; snapshotBytes: number };
  labels: Record<string, string>;
  protection: { delete: boolean };
  createdAt: string;
}

export function toStorageBox(raw: RawStorageBox): StorageBox {
  return {
    id: raw.id,
    name: raw.name,
    status: raw.status,
    type: {
      name: raw.storage_box_type.name,
      sizeBytes: raw.storage_box_type.size,
      deprecation: toDeprecation(raw.storage_box_type.deprecation),
    },
    location: raw.location.name,
    username: raw.username,
    server: raw.server,
    access: {
      reachableExternally: raw.access_settings.reachable_externally,
      samba: raw.access_settings.samba_enabled,
      ssh: raw.access_settings.ssh_enabled,
      webdav: raw.access_settings.webdav_enabled,
      zfs: raw.access_settings.zfs_enabled,
    },
    usage: {
      totalBytes: raw.stats.size,
      dataBytes: raw.stats.size_data,
      snapshotBytes: raw.stats.size_snapshots,
    },
    labels: raw.labels,
    protection: raw.protection,
    createdAt: raw.created,
  };
}

// Storage Boxes live on the Hetzner API (api.hetzner.com), not the Cloud API.
export function listStorageBoxes(
  client: StorageBoxClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/storage_boxes", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.storage_boxes.map(toStorageBox),
  );
}

export function getStorageBox(client: StorageBoxClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/storage_boxes/{id}", { path: { id } });
    return toStorageBox(body.storage_box);
  });
}
