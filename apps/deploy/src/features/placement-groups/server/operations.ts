import type { CloudDeps } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  defaultCloudDeps,
  getResource,
  getResourceProvider,
  listResources,
  markGone,
  recordResource,
  requireWorkspaceCloud,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import {
  createPlacementGroupInput,
  MAX_SERVERS_PER_GROUP,
  placementGroupIdInput,
} from "~/features/placement-groups/placement-groups";
import { groupMembers } from "~/features/placement-groups/server/service";
import { hasHetznerCode } from "~/providers/hetzner/errors";

const NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Placement group not found." });

async function assertNameFree(db: DbOrTx, workspaceId: string, name: string) {
  const groups = await listResources(db, workspaceId, "placement_group");
  if (groups.some((group) => group.name === name)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `A placement group named "${name}" already exists. Choose another name.`,
    });
  }
}

function hasServersError(name: string, count: number) {
  return new TRPCError({
    code: "CONFLICT",
    message: `Placement group "${name}" still has ${count} ${count === 1 ? "server" : "servers"}. Remove them from the group or delete them first.`,
  });
}

// Tests pass deps with a fake Hetzner. The registry uses the default.
export function createPlacementGroupOperations(
  deps: CloudDeps = defaultCloudDeps,
) {
  const create = defineOperation({
    name: "placement_group.create",
    description: `Creates a spread placement group. Servers in it run on different physical hosts, so one host failure takes down at most one of them. Up to ${MAX_SERVERS_PER_GROUP} servers per group. Free.`,
    input: createPlacementGroupInput,
    plan: async ({ db, workspace }, input) => {
      await assertNameFree(db, workspace.id, input.name);
      return {
        summary: `Create placement group "${input.name}"`,
        effects: [
          `Create spread placement group "${input.name}". Its servers run on different hosts.`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "placement_group", id: null, label: input.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      await assertNameFree(db, workspace.id, input.name);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const group = await cloud.provider.createPlacementGroup({
        name: cloud.toHetznerName(input.name),
        labels: cloud.labels,
      });
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "placement_group",
        data: group,
        name: input.name,
      });
      return { id: row.id, name: row.name };
    },
  });

  const remove = defineOperation({
    name: "placement_group.delete",
    description:
      "Deletes an empty placement group. Refused while the group still has servers. Free.",
    input: placementGroupIdInput,
    plan: async ({ db, workspace }, input) => {
      const group = await getResource(
        db,
        workspace.id,
        "placement_group",
        input.id,
      );
      if (!group) throw NOT_FOUND();
      const { serverCount } = groupMembers(group, []);
      if (serverCount > 0) throw hasServersError(group.name, serverCount);
      return {
        summary: `Delete placement group "${group.name}"`,
        effects: [`Delete placement group "${group.name}". It has no servers.`],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: { type: "placement_group", id: group.id, label: group.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      const group = await getResource(
        db,
        workspace.id,
        "placement_group",
        input.id,
      );
      if (!group) throw NOT_FOUND();
      const provider = await getResourceProvider(db, group, deps);
      // The mirror may be behind. Hetzner's current member list decides.
      const live = await provider.getPlacementGroup(Number(group.hetznerId));
      if (live && live.serverIds.length > 0) {
        await updateResourceData(db, {
          id: group.id,
          kind: "placement_group",
          data: live,
        });
        throw hasServersError(group.name, live.serverIds.length);
      }
      if (live) {
        try {
          await provider.deletePlacementGroup(live.id);
        } catch (error) {
          if (!hasHetznerCode(error, "not_found")) throw error;
        }
      }
      await markGone(db, group.id);
      return { id: group.id, name: group.name };
    },
  });

  return { create, remove };
}

export const placementGroupOperations = createPlacementGroupOperations();
