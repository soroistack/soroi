import type { quoteSnapshot } from "~/features/billing/server/service";
import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";

export type PricingCache = Parameters<typeof quoteSnapshot>[1];

// Billing reads the server env, so it loads on use. The operation registry imports this file.
export const billing = () => import("~/features/billing/server/service");

type ImageRow = CloudResourceRow<"image">;

export function snapshotUsageRef(image: {
  hetznerProjectId: string;
  hetznerId: string;
}) {
  return `${image.hetznerProjectId}:image:${image.hetznerId}`;
}

// Starts billing a snapshot by its compressed size, from the time Hetzner created it.
// Hetzner reports the size only when the snapshot is done, so this waits until then.
// openUsage is idempotent, so the sync job may call it again on every run.
export async function openSnapshotUsage(
  db: DbOrTx,
  image: ImageRow,
  options: { pricing?: PricingCache; at?: Date } = {},
) {
  const sizeGb = image.data.imageSizeGb;
  if (
    image.workspaceId === null ||
    image.data.type !== "snapshot" ||
    image.data.status !== "available" ||
    sizeGb === null
  ) {
    return null;
  }
  const { openUsage, quoteSnapshot: quote } = await billing();
  const [line] = (await quote({ sizeGb }, options.pricing)).lines;
  if (!line) throw new Error("The snapshot quote has no line.");
  return openUsage(db, {
    workspaceId: image.workspaceId,
    resourceRef: snapshotUsageRef(image),
    line: { ...line, label: `Snapshot "${image.name}" (${line.quantity} GB)` },
    at: options.at ?? new Date(image.data.createdAt),
  });
}
