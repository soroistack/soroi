import { createFileRoute, notFound } from "@tanstack/react-router";
import { AdminBackupBoxes } from "~/features/admin/components/AdminBackupBoxes";

export const Route = createFileRoute("/_app/admin/backup-boxes")({
  beforeLoad: ({ context }) => {
    if (!context.operatorAccess.can["projects.view"]) throw notFound();
  },
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.admin.backupBoxes.queryOptions(),
    );
  },
  component: AdminBackupBoxes,
});
