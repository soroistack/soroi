import type { CloudResourceData } from "~/features/cloud-resources/cloud-resources";
import type { CloudDeps } from "~/features/cloud-resources/server/service";
import type { PricingCache } from "~/features/snapshots/server/snapshot-billing";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { formatCents } from "~/features/billing/format-money";
import {
  defaultCloudDeps,
  findResourceByHetznerId,
  getResource,
  getResourceProvider,
  markGone,
  recordResource,
  updateResourceData,
  workspaceLabels,
} from "~/features/cloud-resources/server/service";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import {
  billing,
  openSnapshotUsage,
  snapshotUsageRef,
} from "~/features/snapshots/server/snapshot-billing";
import {
  createSnapshotInput,
  renameSnapshotInput,
  restoreSnapshotInput,
  snapshotIdInput,
} from "~/features/snapshots/snapshots";
import { hasHetznerCode } from "~/providers/hetzner/errors";

export interface SnapshotDeps extends CloudDeps {
  // Tests pass a cache backed by the fake price list.
  pricing?: PricingCache;
}

const SERVER_NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Server not found." });

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

function takenAt(createdAt: string) {
  return `${dateFormat.format(new Date(createdAt))} UTC`;
}

async function requireServer(db: DbOrTx, workspaceId: string, id: string) {
  const server = await getResource(db, workspaceId, "server", id);
  if (!server) throw SERVER_NOT_FOUND();
  return server;
}

// An image of the workspace of one type. Backups and snapshots share the "image" kind.
async function requireImage(
  db: DbOrTx,
  workspaceId: string,
  id: string,
  type: "snapshot" | "backup",
) {
  const image = await getResource(db, workspaceId, "image", id);
  if (!image || image.data.type !== type) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message:
        type === "snapshot" ? "Snapshot not found." : "Backup not found.",
    });
  }
  return image;
}

async function serverNameOf(
  db: DbOrTx,
  image: { workspaceId: string | null; hetznerProjectId: string },
  serverHetznerId: number | null,
) {
  if (serverHetznerId === null || image.workspaceId === null) return null;
  const server = await findResourceByHetznerId(db, {
    workspaceId: image.workspaceId,
    projectId: image.hetznerProjectId,
    kind: "server",
    hetznerId: serverHetznerId,
  });
  return server?.name ?? null;
}

// Tests pass deps with a fake Hetzner. The registry uses the default.
export function createSnapshotOperations(
  deps: SnapshotDeps = defaultCloudDeps,
) {
  const quote = async (sizeGb: number) =>
    (await billing()).quoteSnapshot({ sizeGb }, deps.pricing);

  const create = defineOperation({
    name: "snapshot.create",
    description:
      "Takes a snapshot (a full disk image) of a server. The server keeps running. Paid per GB per month by the compressed size; the plan shows the upper bound from the disk size.",
    input: createSnapshotInput,
    plan: async ({ db, workspace }, input) => {
      const server = await requireServer(db, workspace.id, input.serverId);
      const diskGb = server.data.primaryDiskGb;
      const cost = await quote(diskGb);
      return {
        summary: `Snapshot server "${server.name}"`,
        effects: [
          `Take a snapshot "${input.description}" of server "${server.name}" (${diskGb} GB disk)`,
          "The server keeps running. Stop writes or power it off first for a consistent copy.",
          `Billed by the snapshot's compressed size once it is done, at most ${formatCents(cost.monthlyCents)} per month for ${diskGb} GB`,
          "The snapshot stays until you delete it, also when the server is deleted.",
        ],
        destructive: false,
        paid: true,
        cost,
        subject: { type: "image", id: null, label: input.description },
      };
    },
    execute: async ({ db, workspace, trackActions }, input) => {
      const server = await requireServer(db, workspace.id, input.serverId);
      const provider = await getResourceProvider(db, server, deps);
      const created = await provider.createServerSnapshot(
        Number(server.hetznerId),
        {
          description: input.description,
          labels: workspaceLabels(workspace.id),
        },
      );
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: server.hetznerProjectId,
        kind: "image",
        data: created.image,
        name: input.description,
      });
      await trackActions(server.hetznerProjectId, [
        { id: created.action.id, command: created.action.command },
      ]);
      // Usually the size is unknown here. The snapshot sync job opens usage when Hetzner reports it.
      await openSnapshotUsage(db, row, { pricing: deps.pricing });
      return {
        id: row.id,
        description: input.description,
        serverId: server.id,
        status: created.image.status,
      };
    },
  });

  const rename = defineOperation({
    name: "snapshot.rename",
    description: "Changes the description of a snapshot. Free.",
    input: renameSnapshotInput,
    plan: async ({ db, workspace }, input) => {
      const image = await requireImage(db, workspace.id, input.id, "snapshot");
      return {
        summary: `Rename snapshot "${image.name}"`,
        effects: [`Rename snapshot "${image.name}" to "${input.description}"`],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "image", id: image.id, label: input.description },
      };
    },
    execute: async ({ db, workspace }, input) => {
      const image = await requireImage(db, workspace.id, input.id, "snapshot");
      const provider = await getResourceProvider(db, image, deps);
      const updated = await provider.updateImage(Number(image.hetznerId), {
        description: input.description,
      });
      await updateResourceData(db, {
        id: image.id,
        kind: "image",
        data: updated,
        name: input.description,
      });
      return { id: image.id, description: input.description };
    },
  });

  const remove = defineOperation({
    name: "snapshot.delete",
    description:
      "Deletes a snapshot. Servers built from it keep running. Billing for the snapshot stops.",
    input: snapshotIdInput,
    plan: async ({ db, workspace }, input) => {
      const image = await requireImage(db, workspace.id, input.id, "snapshot");
      const size =
        image.data.imageSizeGb === null
          ? ""
          : `, ${image.data.imageSizeGb.toFixed(2)} GB`;
      return {
        summary: `Delete snapshot "${image.name}"`,
        effects: [
          `Delete snapshot "${image.name}" (taken ${takenAt(image.data.createdAt)}${size})`,
          "The snapshot cannot be recovered. Servers built from it keep running.",
          "Billing for the snapshot stops.",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: { type: "image", id: image.id, label: image.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      const image = await requireImage(db, workspace.id, input.id, "snapshot");
      const provider = await getResourceProvider(db, image, deps);
      try {
        await provider.deleteImage(Number(image.hetznerId));
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) throw error;
      }
      await markGone(db, image.id);
      await (
        await billing()
      ).closeUsage(db, {
        workspaceId: workspace.id,
        resourceRef: snapshotUsageRef(image),
      });
      return { id: image.id, description: image.name };
    },
  });

  const restore = defineOperation({
    name: "snapshot.restore",
    description:
      "Rebuilds a server from a snapshot. Destructive: all data on the server's disk is replaced by the snapshot. IPs, volumes and the server type stay. Free.",
    input: restoreSnapshotInput,
    plan: async ({ db, workspace }, input) => {
      const image = await requireImage(db, workspace.id, input.id, "snapshot");
      const server = await requireServer(db, workspace.id, input.serverId);
      assertRestorable(image.data, server.data, server.name);
      return {
        summary: `Restore server "${server.name}" from snapshot "${image.name}"`,
        effects: [
          `Rebuild server "${server.name}" from snapshot "${image.name}" (taken ${takenAt(image.data.createdAt)})`,
          `All data on server "${server.name}" is replaced. Changes since the snapshot are lost.`,
          "The server restarts. Its IPs, attached volumes and type stay.",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: { type: "server", id: server.id, label: server.name },
      };
    },
    execute: async ({ db, workspace, trackActions }, input) => {
      const image = await requireImage(db, workspace.id, input.id, "snapshot");
      const server = await requireServer(db, workspace.id, input.serverId);
      assertRestorable(image.data, server.data, server.name);
      const provider = await getResourceProvider(db, server, deps);
      // A snapshot image has no root password, so the rebuild returns none to keep.
      const rebuilt = await provider.rebuildServer(Number(server.hetznerId), {
        image: image.hetznerId,
      });
      await trackActions(server.hetznerProjectId, [
        { id: rebuilt.action.id, command: rebuilt.action.command },
      ]);
      const fresh = await provider.getServer(Number(server.hetznerId));
      if (fresh) {
        await updateResourceData(db, {
          id: server.id,
          kind: "server",
          data: fresh,
        });
      }
      return { serverId: server.id, snapshotId: image.id };
    },
  });

  const convertBackup = defineOperation({
    name: "snapshot.convert_backup",
    description:
      "Turns an automatic server backup into a snapshot that stays until you delete it. Paid per GB per month like any snapshot.",
    input: snapshotIdInput,
    plan: async ({ db, workspace }, input) => {
      const image = await requireImage(db, workspace.id, input.id, "backup");
      const sizeGb = image.data.imageSizeGb ?? image.data.diskSizeGb;
      const cost = await quote(sizeGb);
      const serverName = await serverNameOf(
        db,
        image,
        image.data.boundToServerId,
      );
      const source = serverName ? ` of server "${serverName}"` : "";
      return {
        summary: `Turn backup "${image.name}" into a snapshot`,
        effects: [
          `Turn backup "${image.name}"${source} (taken ${takenAt(image.data.createdAt)}) into a snapshot`,
          "It no longer rotates out with the server's backups and stays until you delete it.",
          `Billed as a snapshot of ${Math.ceil(sizeGb)} GB: ${formatCents(cost.monthlyCents)} per month`,
        ],
        destructive: false,
        paid: true,
        cost,
        subject: { type: "image", id: image.id, label: image.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      const image = await requireImage(db, workspace.id, input.id, "backup");
      const provider = await getResourceProvider(db, image, deps);
      // Backups carry no labels. The labels let the mirror sync adopt the snapshot after a lost write.
      const updated = await provider.updateImage(Number(image.hetznerId), {
        type: "snapshot",
        labels: workspaceLabels(workspace.id),
      });
      const row = await updateResourceData(db, {
        id: image.id,
        kind: "image",
        data: updated,
      });
      if (row) {
        await openSnapshotUsage(db, row, {
          pricing: deps.pricing,
          at: new Date(),
        });
      }
      return { id: image.id, description: updated.description };
    },
  });

  return { create, rename, remove, restore, convertBackup };
}

function assertRestorable(
  image: CloudResourceData<"image">,
  server: CloudResourceData<"server">,
  serverName: string,
) {
  if (image.status !== "available") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "The snapshot is not ready yet. Try again when it is available.",
    });
  }
  if (image.architecture !== server.serverType.architecture) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `The snapshot is for ${image.architecture} servers and "${serverName}" is ${server.serverType.architecture}. Choose a server of the same architecture.`,
    });
  }
  if (image.diskSizeGb > server.primaryDiskGb) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `The snapshot needs a ${image.diskSizeGb} GB disk and "${serverName}" has ${server.primaryDiskGb} GB. Choose a larger server.`,
    });
  }
}

export const snapshotOperations = createSnapshotOperations();
