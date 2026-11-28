import type { Action } from "~/providers/hetzner/actions";
import type { CloudClient } from "~/providers/hetzner/client";
import type { CloudImage } from "~/providers/hetzner/resources/images";
import { toAction } from "~/providers/hetzner/actions";
import { toCloudImage } from "~/providers/hetzner/resources/images";

// Snapshot and backup images of servers. The image catalog reads live in images.ts.

export interface CreatedImage {
  image: CloudImage;
  action: Action;
}

// Hetzner copies the server disk. The image stays "creating" until the action finishes.
export async function createServerSnapshot(
  client: CloudClient,
  serverId: number,
  input: { description: string; labels?: Record<string, string> },
): Promise<CreatedImage> {
  const body = await client.post("/servers/{id}/actions/create_image", {
    path: { id: serverId },
    body: {
      type: "snapshot",
      description: input.description,
      labels: input.labels,
    },
  });
  if (!body.image || !body.action) {
    throw new Error(`Hetzner returned no image for server ${serverId}`);
  }
  return { image: toCloudImage(body.image), action: toAction(body.action) };
}

// type "snapshot" turns a backup into a snapshot. Hetzner allows no other type change.
export async function updateImage(
  client: CloudClient,
  id: number,
  changes: {
    description?: string;
    type?: "snapshot";
    labels?: Record<string, string>;
  },
) {
  const body = await client.put("/images/{id}", {
    path: { id },
    body: changes,
  });
  if (!body.image) throw new Error(`Hetzner returned no image for ${id}`);
  return toCloudImage(body.image);
}

export async function deleteImage(client: CloudClient, id: number) {
  await client.delete("/images/{id}", { path: { id } });
}
