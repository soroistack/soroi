import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import type { Deprecation } from "~/providers/hetzner/resources/deprecation";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";
import { toDeprecation } from "~/providers/hetzner/resources/deprecation";

type RawImage = CloudResponse<"/images">["images"][number];

export type ImageType = RawImage["type"];

export interface CloudImage {
  id: number;
  type: ImageType;
  status: RawImage["status"];
  name: string | null;
  description: string;
  architecture: RawImage["architecture"];
  osFlavor: RawImage["os_flavor"];
  osVersion: string | null;
  diskSizeGb: number;
  imageSizeGb: number | null;
  createdAt: string;
  boundToServerId: number | null;
  deprecation: Deprecation | null;
  labels: Record<string, string>;
}

export function toCloudImage(raw: RawImage): CloudImage {
  return {
    id: raw.id,
    type: raw.type,
    status: raw.status,
    name: raw.name,
    description: raw.description,
    architecture: raw.architecture,
    osFlavor: raw.os_flavor,
    osVersion: raw.os_version,
    diskSizeGb: raw.disk_size,
    imageSizeGb: raw.image_size,
    createdAt: raw.created,
    boundToServerId: raw.bound_to,
    deprecation: toDeprecation(raw.deprecation),
    labels: raw.labels,
  };
}

export function listImages(
  client: CloudClient,
  filter: {
    types?: ImageType[];
    architecture?: CloudImage["architecture"];
    labelSelector?: string;
  } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/images", {
        query: {
          ...page,
          type: filter.types,
          architecture: filter.architecture,
          label_selector: filter.labelSelector,
        },
      }),
    (body) => body.images.map(toCloudImage),
  );
}

export function getImage(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/images/{id}", { path: { id } });
    return body.image ? toCloudImage(body.image) : null;
  });
}
