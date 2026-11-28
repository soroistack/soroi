import { z } from "zod/v4";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import { listSnapshots } from "~/features/snapshots/server/service";

export const listSnapshotsTool = defineMcpTool({
  name: "list_snapshots",
  title: "List snapshots",
  description:
    "Lists the workspace's server snapshots and the automatic backups of its servers: description, status, compressed size in GB, and for snapshots the monthly price in euro cents without VAT. Use snapshot_restore to rebuild a server from a snapshot and snapshot_convert_backup to keep a backup.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const { snapshots, backups } = await listSnapshots(db, workspace.id);
    const pick = (image: (typeof snapshots)[number]) => ({
      id: image.id,
      description: image.description,
      status: image.status,
      imageSizeGb: image.imageSizeGb,
      diskSizeGb: image.diskSizeGb,
      architecture: image.architecture,
      createdAt: image.createdAt,
    });
    return {
      text: `${snapshots.length} snapshots and ${backups.length} backups.`,
      data: {
        snapshots: snapshots.map((image) => ({
          ...pick(image),
          monthlyCents: image.monthlyCents,
        })),
        backups: backups.map((image) => ({
          ...pick(image),
          server: image.server,
        })),
      },
    };
  },
});

export const snapshotTools = [listSnapshotsTool];
