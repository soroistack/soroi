import { z } from "zod/v4";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import {
  DATA_COPY_MAX_BYTES,
  OFFSITE_RETENTION_DAYS,
} from "~/features/offsite-backups/offsite-backups";
import { listDataCopies } from "~/features/offsite-backups/server/service";

export const listAppDataCopiesTool = defineMcpTool({
  name: "list_app_data_copies",
  title: "List locked copies of app folders",
  description: `Lists the nightly locked copies of each app's persistent folder (its dataPath, e.g. SQLite files or git repositories) from the last ${OFFSITE_RETENTION_DAYS} days: app, object key, status (uploaded, failed, skipped, queued), size, error and the date until which nobody can delete it. Each copy is a gpg-encrypted tar in the locked backup bucket. Folders over ${DATA_COPY_MAX_BYTES / 1024 ** 3} GB are skipped. No tool restores a copy: the owner runs \`pnpm data-copy:fetch <object key> <new folder>\` on the Soroi Deploy server, which never touches the live folder.`,
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const copies = await listDataCopies(db, {
      workspaceId: workspace.id,
      now: new Date(),
    });
    const uploaded = copies.filter((copy) => copy.status === "uploaded");
    const apps = new Set(copies.map((copy) => copy.appSlug));
    return {
      text: `${uploaded.length} locked ${uploaded.length === 1 ? "copy" : "copies"} of ${apps.size} app ${apps.size === 1 ? "folder" : "folders"}.`,
      data: copies,
    };
  },
});

export const offsiteBackupTools = [listAppDataCopiesTool];
