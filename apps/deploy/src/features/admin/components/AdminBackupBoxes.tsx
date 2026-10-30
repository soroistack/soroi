import { useSuspenseQuery } from "@tanstack/react-query";
import { BackupBoxFill } from "~/features/admin/components/BackupBoxFill";
import { useTRPC } from "~/platform/trpc-client";
import { PageHeader } from "~/ui/PageHeader";

export function AdminBackupBoxes() {
  const trpc = useTRPC();
  const { data: boxes } = useSuspenseQuery(
    trpc.admin.backupBoxes.queryOptions(),
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Backup boxes"
        description="Orbit-owned Storage Boxes that hold app server backups. Manage each one on its backups project."
        meta={`${boxes.length} boxes`}
      />
      <BackupBoxFill boxes={boxes} />
    </div>
  );
}
