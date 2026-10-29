import type { quoteVolume } from "~/features/billing/server/service";
import type {
  CloudDeps,
  CloudResourceRow,
} from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import type { Action } from "~/providers/hetzner/actions";
import type { CloudProvider } from "~/providers/hetzner/capabilities";
import type { Clock } from "~/providers/hetzner/clock";
import { TRPCError } from "@trpc/server";
import { formatCents } from "~/features/billing/format-money";
import {
  defaultCloudDeps,
  findResourceByHetznerId,
  getResource,
  getResourceProvider,
  listResources,
  markGone,
  recordResource,
  requireWorkspaceCloud,
  toHetznerName,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import { findLocation } from "~/features/locations/locations";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import {
  attachVolumeInput,
  createVolumeInput,
  renameVolumeInput,
  resizeVolumeInput,
  volumeIdInput,
} from "~/features/volumes/volumes";
import { hasHetznerCode } from "~/providers/hetzner/errors";

export interface VolumeDeps extends CloudDeps {
  // Drives action polling. Tests pass a manual clock.
  clock?: Clock;
  // Tests pass a cache backed by the fake price list.
  pricing?: Parameters<typeof quoteVolume>[1];
}

// Billing reads the server env, so it loads on use. The operation registry imports this file.
const billing = () => import("~/features/billing/server/service");

const VOLUME_NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Volume not found." });

const SERVER_NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Server not found." });

// A volume action that hangs should not hold the request forever. The mirror sync catches up.
const ACTION_WAIT_MS = 5 * 60 * 1000;

type VolumeRow = CloudResourceRow<"volume">;
type ServerRow = CloudResourceRow<"server">;

function usageRef(volume: { hetznerProjectId: string; hetznerId: string }) {
  return `${volume.hetznerProjectId}:volume:${volume.hetznerId}`;
}

function place(location: string) {
  const known = findLocation(location);
  return known ? `${known.city} (${location})` : location;
}

async function requireVolume(db: DbOrTx, workspaceId: string, id: string) {
  const volume = await getResource(db, workspaceId, "volume", id);
  if (!volume) throw VOLUME_NOT_FOUND();
  return volume;
}

async function requireServer(db: DbOrTx, workspaceId: string, id: string) {
  const server = await getResource(db, workspaceId, "server", id);
  if (!server) throw SERVER_NOT_FOUND();
  return server;
}

// The workspace's server row the volume is attached to. Null when detached.
async function attachedServer(db: DbOrTx, volume: VolumeRow) {
  const assignee = volume.data.assignee;
  if (assignee?.type !== "server") return null;
  const server = await findResourceByHetznerId(db, {
    workspaceId: volume.workspaceId ?? "",
    projectId: volume.hetznerProjectId,
    kind: "server",
    hetznerId: assignee.id,
  });
  return { hetznerId: assignee.id, row: server };
}

function serverLabel(attached: { hetznerId: number; row: ServerRow | null }) {
  return attached.row
    ? `"${attached.row.name}"`
    : `with Hetzner ID ${attached.hetznerId}`;
}

async function assertNameFree(
  db: DbOrTx,
  workspaceId: string,
  name: string,
  exceptId?: string,
) {
  const volumes = await listResources(db, workspaceId, "volume");
  if (
    volumes.some((volume) => volume.name === name && volume.id !== exceptId)
  ) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `A volume named "${name}" already exists. Choose another name.`,
    });
  }
}

function assertSameLocation(volumeLocation: string, server: ServerRow) {
  if (server.data.location !== volumeLocation) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Server "${server.name}" is in ${place(server.data.location)} and the volume is in ${place(volumeLocation)}. A volume attaches only to a server in its own location.`,
    });
  }
}

async function assertDetached(db: DbOrTx, volume: VolumeRow, next: string) {
  const attached = await attachedServer(db, volume);
  if (attached) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `Volume "${volume.name}" is attached to server ${serverLabel(attached)}. ${next}`,
    });
  }
}

// Waits for Hetzner to finish the actions. A failed action fails the operation with Hetzner's message.
async function finishActions(
  provider: CloudProvider,
  actions: Action[],
  clock: Clock | undefined,
) {
  const signal = AbortSignal.timeout(ACTION_WAIT_MS);
  for (const action of actions) {
    let done;
    try {
      done = await provider.waitForAction(action.id, { clock, signal });
    } catch (error) {
      if (signal.aborted) return;
      throw error;
    }
    if (done.status === "error") {
      throw new Error(
        `Hetzner ${action.command} failed: ${done.error?.message ?? "unknown error"}`,
      );
    }
  }
}

// Writes Hetzner's current view of the volume, and of the servers it moved between, to the mirror.
async function refreshMirror(
  db: DbOrTx,
  provider: CloudProvider,
  volume: VolumeRow,
  serverHetznerIds: number[],
) {
  const fresh = await provider.getVolume(Number(volume.hetznerId));
  if (fresh) {
    await updateResourceData(db, {
      id: volume.id,
      kind: "volume",
      data: fresh,
    });
  } else {
    await markGone(db, volume.id);
  }
  for (const hetznerId of new Set(serverHetznerIds)) {
    const row = await findResourceByHetznerId(db, {
      workspaceId: volume.workspaceId ?? "",
      projectId: volume.hetznerProjectId,
      kind: "server",
      hetznerId,
    });
    const server = row ? await provider.getServer(hetznerId) : null;
    if (row && server) {
      await updateResourceData(db, {
        id: row.id,
        kind: "server",
        data: server,
      });
    }
  }
  return fresh;
}

function trackable(actions: Action[]) {
  return actions.map((action) => ({ id: action.id, command: action.command }));
}

// Tests pass deps with a fake Hetzner. The registry uses the default.
export function createVolumeOperations(deps: VolumeDeps = defaultCloudDeps) {
  const quote = async (input: { sizeGb: number; location: string }) =>
    (await billing()).quoteVolume(input, deps.pricing);

  const create = defineOperation({
    name: "volume.create",
    description:
      "Creates a block storage volume (10-10240 GB) in one location, optionally formatted (ext4 or xfs) and attached to a server in the same location. Paid per GB per month.",
    input: createVolumeInput,
    plan: async ({ db, workspace }, input) => {
      await assertNameFree(db, workspace.id, input.name);
      const server = input.serverId
        ? await requireServer(db, workspace.id, input.serverId)
        : null;
      if (server) assertSameLocation(input.location, server);
      const cost = await quote(input);
      const effects = [
        `Create ${input.sizeGb} GB volume "${input.name}" in ${place(input.location)}`,
        input.format === "none"
          ? "Leave it unformatted. Format it on the server before use."
          : `Format it as ${input.format}`,
      ];
      if (server) {
        effects.push(
          input.automount
            ? `Attach it to server "${server.name}" and mount it under /mnt`
            : `Attach it to server "${server.name}". Mount it on the server yourself.`,
        );
      }
      effects.push(
        `Billed hourly, at most ${formatCents(cost.monthlyCents)} per month`,
      );
      return {
        summary: `Create volume "${input.name}" (${input.sizeGb} GB)`,
        effects,
        destructive: false,
        paid: true,
        cost,
        quota: { volumeGb: input.sizeGb },
        subject: { type: "volume", id: null, label: input.name },
      };
    },
    execute: async ({ db, workspace, trackActions }, input) => {
      await assertNameFree(db, workspace.id, input.name);
      const server = input.serverId
        ? await requireServer(db, workspace.id, input.serverId)
        : null;
      if (server) assertSameLocation(input.location, server);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const created = await cloud.provider.createVolume({
        name: cloud.toHetznerName(input.name),
        sizeGb: input.sizeGb,
        location: input.location,
        format: input.format === "none" ? undefined : input.format,
        serverId: server ? Number(server.hetznerId) : undefined,
        automount: input.automount,
        labels: cloud.labels,
      });
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "volume",
        data: created.volume,
        name: input.name,
      });
      const [line] = (await quote(input)).lines;
      if (!line) throw new Error("The volume quote has no line.");
      await (
        await billing()
      ).openUsage(db, {
        workspaceId: workspace.id,
        resourceRef: usageRef(row),
        line,
      });
      const actions = [created.action, ...created.nextActions];
      await trackActions(cloud.projectId, trackable(actions));
      await finishActions(cloud.provider, actions, deps.clock);
      const fresh = await refreshMirror(
        db,
        cloud.provider,
        row,
        server ? [Number(server.hetznerId)] : [],
      );
      return {
        id: row.id,
        name: row.name,
        sizeGb: input.sizeGb,
        location: input.location,
        linuxDevice: fresh?.linuxDevice ?? created.volume.linuxDevice,
        serverId: server?.id ?? null,
      };
    },
  });

  const attach = defineOperation({
    name: "volume.attach",
    description:
      "Attaches a detached volume to a server in the same location, optionally mounting it automatically. Free.",
    input: attachVolumeInput,
    plan: async ({ db, workspace }, input) => {
      const volume = await requireVolume(db, workspace.id, input.id);
      const server = await requireServer(db, workspace.id, input.serverId);
      await assertDetached(db, volume, "Detach it first.");
      assertSameLocation(volume.data.location, server);
      return {
        summary: `Attach volume "${volume.name}" to server "${server.name}"`,
        effects: [
          `Attach volume "${volume.name}" (${volume.data.sizeGb} GB) to server "${server.name}" in ${place(server.data.location)}`,
          input.automount
            ? "Mount it on the server under /mnt"
            : "Do not mount it. Mount it on the server yourself.",
          `The server sees it as ${volume.data.linuxDevice}`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "volume", id: volume.id, label: volume.name },
      };
    },
    execute: async ({ db, workspace, trackActions }, input) => {
      const volume = await requireVolume(db, workspace.id, input.id);
      const server = await requireServer(db, workspace.id, input.serverId);
      await assertDetached(db, volume, "Detach it first.");
      assertSameLocation(volume.data.location, server);
      const provider = await getResourceProvider(db, volume, deps);
      const action = await provider.attachVolume(Number(volume.hetznerId), {
        serverId: Number(server.hetznerId),
        automount: input.automount,
      });
      await trackActions(volume.hetznerProjectId, trackable([action]));
      await finishActions(provider, [action], deps.clock);
      await refreshMirror(db, provider, volume, [Number(server.hetznerId)]);
      return { id: volume.id, serverId: server.id };
    },
  });

  const detach = defineOperation({
    name: "volume.detach",
    description:
      "Detaches a volume from its server. Unmount it on the server first, or unwritten data is lost. The volume and its data stay. Free.",
    input: volumeIdInput,
    plan: async ({ db, workspace }, input) => {
      const volume = await requireVolume(db, workspace.id, input.id);
      const attached = await attachedServer(db, volume);
      if (!attached) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `Volume "${volume.name}" is not attached to a server.`,
        });
      }
      const label = serverLabel(attached);
      return {
        summary: `Detach volume "${volume.name}" from server ${label}`,
        effects: [
          `Detach volume "${volume.name}" from server ${label}`,
          `Server ${label} loses access to ${volume.data.linuxDevice} at once. Unmount it first, or data not yet written is lost.`,
          "The volume and its data stay. Billing continues.",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "volume", id: volume.id, label: volume.name },
      };
    },
    execute: async ({ db, workspace, trackActions }, input) => {
      const volume = await requireVolume(db, workspace.id, input.id);
      const provider = await getResourceProvider(db, volume, deps);
      const attached = volume.data.assignee;
      const action = await provider.detachVolume(Number(volume.hetznerId));
      await trackActions(volume.hetznerProjectId, trackable([action]));
      await finishActions(provider, [action], deps.clock);
      await refreshMirror(db, provider, volume, attached ? [attached.id] : []);
      return { id: volume.id };
    },
  });

  const resize = defineOperation({
    name: "volume.resize",
    description:
      "Grows a volume to a larger size in GB. Volumes cannot shrink. Grow the file system on the server afterwards. Paid: the price rises with the size.",
    input: resizeVolumeInput,
    plan: async ({ db, workspace }, input) => {
      const volume = await requireVolume(db, workspace.id, input.id);
      const from = volume.data.sizeGb;
      if (input.sizeGb <= from) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Volumes can only grow. "${volume.name}" has ${from} GB. Choose more than ${from} GB.`,
        });
      }
      const location = volume.data.location;
      const [before, after] = await Promise.all([
        quote({ sizeGb: from, location }),
        quote({ sizeGb: input.sizeGb, location }),
      ]);
      const delta = after.monthlyCents - before.monthlyCents;
      const added = input.sizeGb - from;
      const growHint =
        volume.data.format === "xfs"
          ? "xfs_growfs on the mount point"
          : `resize2fs ${volume.data.linuxDevice}`;
      return {
        summary: `Grow volume "${volume.name}" to ${input.sizeGb} GB`,
        effects: [
          `Grow volume "${volume.name}" from ${from} GB to ${input.sizeGb} GB`,
          `New price: at most ${formatCents(after.monthlyCents)} per month (now ${formatCents(before.monthlyCents)})`,
          `Then grow the file system on the server, e.g. with ${growHint}`,
          "A volume cannot shrink later.",
        ],
        destructive: false,
        paid: true,
        cost: {
          lines: [
            { label: `${added} GB more volume space`, monthlyCents: delta },
          ],
          monthlyCents: delta,
        },
        quota: { volumeGb: added },
        subject: { type: "volume", id: volume.id, label: volume.name },
      };
    },
    execute: async ({ db, workspace, trackActions }, input) => {
      const volume = await requireVolume(db, workspace.id, input.id);
      if (input.sizeGb <= volume.data.sizeGb) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `Volume "${volume.name}" already has ${volume.data.sizeGb} GB.`,
        });
      }
      const provider = await getResourceProvider(db, volume, deps);
      const action = await provider.resizeVolume(
        Number(volume.hetznerId),
        input.sizeGb,
      );
      await trackActions(volume.hetznerProjectId, trackable([action]));
      await finishActions(provider, [action], deps.clock);
      const [line] = (
        await quote({ sizeGb: input.sizeGb, location: volume.data.location })
      ).lines;
      if (!line) throw new Error("The volume quote has no line.");
      await (
        await billing()
      ).changeUsage(db, {
        workspaceId: workspace.id,
        resourceRef: usageRef(volume),
        line,
      });
      await refreshMirror(db, provider, volume, []);
      return { id: volume.id, sizeGb: input.sizeGb };
    },
  });

  const rename = defineOperation({
    name: "volume.rename",
    description: "Renames a volume. Servers and data are not affected. Free.",
    input: renameVolumeInput,
    plan: async ({ db, workspace }, input) => {
      const volume = await requireVolume(db, workspace.id, input.id);
      await assertNameFree(db, workspace.id, input.name, volume.id);
      return {
        summary: `Rename volume "${volume.name}" to "${input.name}"`,
        effects: [`Rename volume "${volume.name}" to "${input.name}"`],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "volume", id: volume.id, label: input.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      const volume = await requireVolume(db, workspace.id, input.id);
      await assertNameFree(db, workspace.id, input.name, volume.id);
      const provider = await getResourceProvider(db, volume, deps);
      const updated = await provider.updateVolume(Number(volume.hetznerId), {
        name: toHetznerName(workspace.id, input.name),
      });
      await updateResourceData(db, {
        id: volume.id,
        kind: "volume",
        data: updated,
        name: input.name,
      });
      return { id: volume.id, name: input.name };
    },
  });

  const remove = defineOperation({
    name: "volume.delete",
    description:
      "Deletes a detached volume and all data on it. Detach it from its server first. Billing stops.",
    input: volumeIdInput,
    plan: async ({ db, workspace }, input) => {
      const volume = await requireVolume(db, workspace.id, input.id);
      await assertDetached(db, volume, "Detach it before you delete it.");
      return {
        summary: `Delete volume "${volume.name}"`,
        effects: [
          `Delete volume "${volume.name}" (${volume.data.sizeGb} GB in ${place(volume.data.location)}) and all data on it`,
          "The data cannot be recovered.",
          "Billing for the volume stops.",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: { type: "volume", id: volume.id, label: volume.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      const volume = await requireVolume(db, workspace.id, input.id);
      await assertDetached(db, volume, "Detach it before you delete it.");
      const provider = await getResourceProvider(db, volume, deps);
      try {
        await provider.deleteVolume(Number(volume.hetznerId));
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) throw error;
      }
      await markGone(db, volume.id);
      await (
        await billing()
      ).closeUsage(db, {
        workspaceId: workspace.id,
        resourceRef: usageRef(volume),
      });
      return { id: volume.id, name: volume.name };
    },
  });

  return { create, attach, detach, resize, rename, remove };
}

export const volumeOperations = createVolumeOperations();
