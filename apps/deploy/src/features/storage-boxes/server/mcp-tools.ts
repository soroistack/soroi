import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import {
  getStorageBoxDetail,
  listStorageBoxes,
} from "~/features/storage-boxes/server/service";

export const listStorageBoxesTool = defineMcpTool({
  name: "list_storage_boxes",
  title: "List Storage Boxes",
  description:
    "Lists the Storage Boxes of the workspace: type, location, status, size and used space in bytes, host and user name. Passwords are never shown.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const boxes = await listStorageBoxes(db, workspace.id);
    return { text: `${boxes.length} Storage Boxes.`, data: boxes };
  },
});

export const getStorageBoxTool = defineMcpTool({
  name: "get_storage_box",
  title: "Get Storage Box",
  description:
    "Shows one Storage Box: access methods, connection host and user, usage, sub-accounts (with IDs for storage_box_delete_subaccount), snapshots and the snapshot schedule. Passwords are never shown.",
  access: "read",
  input: z.object({
    storageBoxId: z.uuid().describe("The Soroi Deploy ID of the Storage Box."),
  }),
  run: async ({ db, workspace }, input) => {
    const detail = await getStorageBoxDetail(db, {
      workspaceId: workspace.id,
      storageBoxId: input.storageBoxId,
    });
    if (!detail) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Storage Box not found.",
      });
    }
    const { pendingReveals: _pending, ...data } = detail;
    return {
      text: `${detail.name}: ${detail.type.toUpperCase()} in ${detail.location}, ${detail.status}.`,
      data,
    };
  },
});

export const storageBoxTools = [listStorageBoxesTool, getStorageBoxTool];
