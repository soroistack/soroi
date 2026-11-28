import type {
  Reply,
  Route,
  RouteContext,
} from "~/providers/hetzner/fake/fake-http";
import type {
  RawImage,
  RawServer,
  RawVolume,
} from "~/providers/hetzner/fake/fake-state";
import { z } from "zod/v4";
import { findFakeLocation } from "~/providers/hetzner/fake/catalog";
import {
  fail,
  invalidInput,
  notFound,
  numericParam,
  ok,
} from "~/providers/hetzner/fake/fake-http";

// Volumes, snapshot and backup images, and placement groups. Reads of these live in resource-routes.ts.

const labels = z.record(z.string(), z.string());
const assignee = z.object({ id: z.number(), type: z.string() });

const createVolumeBody = z.object({
  name: z.string().min(1),
  size: z.number().int(),
  location: z.string().optional(),
  format: z.enum(["ext4", "xfs"]).optional(),
  labels: labels.optional(),
  automount: z.boolean().optional(),
  server: z.number().optional(),
  assignee: assignee.optional(),
});

const MIN_VOLUME_GB = 10;
const MAX_VOLUME_GB = 10_240;

function findServer(context: RouteContext, id: number) {
  return context.engine.state.servers.find((entry) => entry.id === id) ?? null;
}

function withVolume(
  context: RouteContext,
  handle: (volume: RawVolume) => Reply,
): Reply {
  const id = numericParam(context, "id");
  const volume = context.engine.state.volumes.find((entry) => entry.id === id);
  if (!volume) return notFound("volume");
  return context.engine.hasRunningAction("volume", volume.id)
    ? fail(423, "locked", "volume is locked")
    : handle(volume);
}

function attachNow(volume: RawVolume, server: RawServer) {
  volume.server = server.id;
  volume.assignee = { id: server.id, type: "server" };
  const volumes = server.volumes ?? [];
  server.volumes = volumes.includes(volume.id)
    ? volumes
    : [...volumes, volume.id];
}

function detachNow(context: RouteContext, volume: RawVolume) {
  const serverId = volume.server;
  volume.server = null;
  volume.assignee = null;
  if (serverId === null) return;
  const server = findServer(context, serverId);
  if (server) {
    server.volumes = (server.volumes ?? []).filter((id) => id !== volume.id);
  }
}

// Checks that a server can take the volume. Null when it can.
function attachRefusal(volume: RawVolume, server: RawServer | null) {
  if (!server) return invalidInput("assignee", "server not found");
  if (volume.server !== null) {
    return fail(409, "conflict", "volume is already attached to a server");
  }
  if (server.location.name !== volume.location.name) {
    return invalidInput(
      "assignee",
      "server and volume must be in the same location",
    );
  }
  return null;
}

function createVolume(context: RouteContext): Reply {
  const { engine } = context;
  const parsed = createVolumeBody.safeParse(context.body);
  if (!parsed.success) return invalidInput("body", parsed.error.message);
  const input = parsed.data;
  if (input.size < MIN_VOLUME_GB || input.size > MAX_VOLUME_GB) {
    return invalidInput(
      "size",
      `size must be between ${MIN_VOLUME_GB} and ${MAX_VOLUME_GB}`,
    );
  }
  if (engine.state.volumes.some((volume) => volume.name === input.name)) {
    return fail(409, "uniqueness_error", "volume name is already used", {
      fields: [{ name: "name" }],
    });
  }
  const serverId = input.assignee?.id ?? input.server;
  const server = serverId === undefined ? null : findServer(context, serverId);
  if (serverId !== undefined && !server) {
    return invalidInput("assignee", "server not found");
  }
  if (server && input.location !== undefined) {
    return invalidInput("location", "set either location or server");
  }
  const location = server
    ? server.location
    : findFakeLocation(input.location ?? "");
  if (!location) return invalidInput("location", "location not found");

  const id = engine.nextId();
  const volume: RawVolume = {
    id,
    created: engine.isoNow(),
    name: input.name,
    server: null,
    assignee: null,
    location: structuredClone(location),
    size: input.size,
    linux_device: `/dev/disk/by-id/scsi-0HC_Volume_${id}`,
    protection: { delete: false },
    labels: input.labels ?? {},
    status: "creating",
    format: input.format ?? null,
  };
  engine.state.volumes.push(volume);
  const action = engine.startAction(
    "create_volume",
    [{ id, type: "volume" }],
    () => {
      volume.status = "available";
    },
  );
  const nextActions = [];
  if (server) {
    nextActions.push(
      engine.startAction(
        "attach_volume",
        [
          { id, type: "volume" },
          { id: server.id, type: "server" },
        ],
        () => attachNow(volume, server),
      ),
    );
  }
  return ok(
    {
      volume: structuredClone(volume),
      action,
      next_actions: nextActions,
    },
    201,
  );
}

function snapshotSize(diskGb: number) {
  // Deterministic stand-in for the compressed size Hetzner reports.
  return diskGb / 8 + 0.25;
}

function createImage(context: RouteContext): Reply {
  const { engine } = context;
  const id = numericParam(context, "id");
  const server = id === null ? null : findServer(context, id);
  if (!server) return notFound("server");
  if (engine.hasRunningAction("server", server.id)) {
    return fail(423, "locked", "server is locked");
  }
  const parsed = z
    .object({
      description: z.string().optional(),
      type: z.enum(["snapshot", "backup"]).optional(),
      labels: labels.optional(),
    })
    .safeParse(context.body ?? {});
  if (!parsed.success) return invalidInput("body", parsed.error.message);
  const type = parsed.data.type ?? "snapshot";
  const image: RawImage = {
    id: engine.nextId(),
    type,
    status: "creating",
    name: null,
    description: parsed.data.description ?? `${server.name}-${type}`,
    image_size: null,
    disk_size: server.primary_disk_size,
    created: engine.isoNow(),
    created_from: { id: server.id, name: server.name },
    bound_to: type === "backup" ? server.id : null,
    os_flavor: server.image?.os_flavor ?? "unknown",
    os_version: server.image?.os_version ?? null,
    rapid_deploy: false,
    protection: { delete: false },
    deprecated: null,
    deprecation: null,
    deleted: null,
    labels: parsed.data.labels ?? {},
    architecture: server.server_type.architecture,
  };
  engine.state.images.push(image);
  const action = engine.startAction(
    "create_image",
    [
      { id: server.id, type: "server" },
      { id: image.id, type: "image" },
    ],
    () => {
      image.status = "available";
      image.image_size = snapshotSize(image.disk_size);
    },
  );
  return ok({ image: structuredClone(image), action }, 201);
}

function withStateImage(
  context: RouteContext,
  handle: (image: RawImage) => Reply,
): Reply {
  const id = numericParam(context, "id");
  const image = context.engine.state.images.find((entry) => entry.id === id);
  return image ? handle(image) : notFound("image");
}

export const storageRoutes: Route[] = [
  { method: "POST", path: "/volumes", handle: createVolume },
  {
    method: "PUT",
    path: "/volumes/{id}",
    handle: (context) =>
      withVolume(context, (volume) => {
        const parsed = z
          .object({ name: z.string().min(1).optional(), labels: labels })
          .partial()
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const { name } = parsed.data;
        if (
          name !== undefined &&
          context.engine.state.volumes.some(
            (entry) => entry.name === name && entry.id !== volume.id,
          )
        ) {
          return fail(409, "uniqueness_error", "volume name is already used");
        }
        if (name !== undefined) volume.name = name;
        if (parsed.data.labels !== undefined)
          volume.labels = parsed.data.labels;
        return ok({ volume: structuredClone(volume) });
      }),
  },
  {
    method: "DELETE",
    path: "/volumes/{id}",
    handle: (context) =>
      withVolume(context, (volume) => {
        if (volume.server !== null) {
          return fail(409, "conflict", "volume is still attached to a server");
        }
        const { state } = context.engine;
        state.volumes = state.volumes.filter((entry) => entry !== volume);
        return { status: 204 };
      }),
  },
  {
    method: "POST",
    path: "/volumes/{id}/actions/attach",
    handle: (context) =>
      withVolume(context, (volume) => {
        const parsed = z
          .object({
            server: z.number().optional(),
            assignee: assignee.optional(),
            automount: z.boolean().optional(),
          })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const serverId = parsed.data.assignee?.id ?? parsed.data.server;
        const server =
          serverId === undefined ? null : findServer(context, serverId);
        const refusal = attachRefusal(volume, server);
        if (refusal || !server) {
          return refusal ?? invalidInput("assignee", "is required");
        }
        const action = context.engine.startAction(
          "attach_volume",
          [
            { id: volume.id, type: "volume" },
            { id: server.id, type: "server" },
          ],
          () => attachNow(volume, server),
        );
        return ok({ action }, 201);
      }),
  },
  {
    method: "POST",
    path: "/volumes/{id}/actions/detach",
    handle: (context) =>
      withVolume(context, (volume) => {
        if (volume.server === null) {
          return fail(409, "conflict", "volume is not attached");
        }
        const action = context.engine.startAction(
          "detach_volume",
          [
            { id: volume.id, type: "volume" },
            { id: volume.server, type: "server" },
          ],
          () => detachNow(context, volume),
        );
        return ok({ action }, 201);
      }),
  },
  {
    method: "POST",
    path: "/volumes/{id}/actions/resize",
    handle: (context) =>
      withVolume(context, (volume) => {
        const parsed = z
          .object({ size: z.number().int() })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("size", "is required");
        const { size } = parsed.data;
        if (size <= volume.size) {
          return invalidInput("size", "volumes can only grow");
        }
        if (size > MAX_VOLUME_GB) {
          return invalidInput("size", `size must be at most ${MAX_VOLUME_GB}`);
        }
        const action = context.engine.startAction(
          "resize_volume",
          [{ id: volume.id, type: "volume" }],
          () => {
            volume.size = size;
          },
        );
        return ok({ action }, 201);
      }),
  },
  {
    method: "POST",
    path: "/servers/{id}/actions/create_image",
    handle: createImage,
  },
  {
    method: "PUT",
    path: "/images/{id}",
    handle: (context) =>
      withStateImage(context, (image) => {
        const parsed = z
          .object({
            description: z.string(),
            type: z.literal("snapshot"),
            labels,
          })
          .partial()
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        if (parsed.data.description !== undefined)
          image.description = parsed.data.description;
        if (parsed.data.labels !== undefined) image.labels = parsed.data.labels;
        if (parsed.data.type === "snapshot" && image.type === "backup") {
          image.type = "snapshot";
          image.bound_to = null;
        }
        return ok({ image: structuredClone(image) });
      }),
  },
  {
    method: "DELETE",
    path: "/images/{id}",
    handle: (context) =>
      withStateImage(context, (image) => {
        const { state } = context.engine;
        state.images = state.images.filter((entry) => entry !== image);
        return { status: 204 };
      }),
  },
  {
    method: "POST",
    path: "/placement_groups",
    handle: (context) => {
      const parsed = z
        .object({
          name: z.string().min(1),
          type: z.literal("spread"),
          labels: labels.optional(),
        })
        .safeParse(context.body);
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      const { state } = context.engine;
      if (state.placementGroups.some((g) => g.name === parsed.data.name)) {
        return fail(409, "uniqueness_error", "name is already used", {
          fields: [{ name: "name" }],
        });
      }
      const group = {
        id: context.engine.nextId(),
        name: parsed.data.name,
        type: "spread" as const,
        labels: parsed.data.labels ?? {},
        servers: [],
        created: context.engine.isoNow(),
      };
      state.placementGroups.push(group);
      return ok({ placement_group: structuredClone(group) }, 201);
    },
  },
  {
    method: "DELETE",
    path: "/placement_groups/{id}",
    handle: (context) => {
      const id = numericParam(context, "id");
      const { state } = context.engine;
      const group = state.placementGroups.find((entry) => entry.id === id);
      if (!group) return notFound("placement_group");
      if (group.servers.length > 0) {
        return fail(409, "conflict", "placement group still has servers");
      }
      state.placementGroups = state.placementGroups.filter(
        (entry) => entry !== group,
      );
      return { status: 204 };
    },
  },
];
