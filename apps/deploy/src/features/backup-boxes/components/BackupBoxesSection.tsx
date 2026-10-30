import { useSuspenseQuery } from "@tanstack/react-query";
import { Can } from "~/features/admin/components/Can";
import { BackupBoxSettingsForm } from "~/features/backup-boxes/components/BackupBoxSettingsForm";
import { CreateBackupBoxForm } from "~/features/backup-boxes/components/CreateBackupBoxForm";
import { RegisterBackupBoxForm } from "~/features/backup-boxes/components/RegisterBackupBoxForm";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Card } from "~/ui/Card";

export function BackupBoxesSection({ projectId }: { projectId: string }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.backupBoxes.list.queryOptions({ projectId }),
  );

  return (
    <div className="flex flex-col gap-6">
      <Card
        title="Shared Postgres backup boxes"
        description="Each app server gets its own sub-account here, with SSH only and a home folder only it can see. Object Storage keys never reach app servers."
      >
        {data.boxes.length === 0 ? (
          <p className="text-fg-muted text-sm">
            No boxes yet. Shared Postgres runs without backups until one takes
            accounts.
          </p>
        ) : (
          <ul className="flex flex-col gap-6">
            {data.boxes.map((box) => (
              <li key={box.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-fg font-medium">{box.name}</span>
                  <Badge mono>{box.host}</Badge>
                  <Badge>{box.location}</Badge>
                  <Badge mono>
                    {box.subaccountCount} / {box.subaccountLimit} accounts
                  </Badge>
                  <Badge mono>
                    {formatBytes(box.usedBytes)} of{" "}
                    {formatBytes(box.capacityBytes)}
                  </Badge>
                  {box.snapshotPlanEnabled ? (
                    <Badge>daily snapshots</Badge>
                  ) : (
                    <Badge tone="flare">no snapshots</Badge>
                  )}
                  {box.takesAccounts ? (
                    <Badge tone="ion">Taking accounts</Badge>
                  ) : (
                    <Badge>
                      {box.hostKeys.length === 0 ? "Needs host keys" : "Closed"}
                    </Badge>
                  )}
                </div>
                <Can permission="projects.manage">
                  <BackupBoxSettingsForm projectId={projectId} box={box} />
                </Can>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {data.leftovers.length > 0 ? (
        <Card
          title="Folders to clean up"
          description="Hetzner keeps a deleted sub-account's files. Remove these folders over SSH with the box's main account."
        >
          <ul className="text-fg-muted flex flex-col gap-1 font-mono text-xs">
            {data.leftovers.map((folder) => (
              <li key={`${folder.boxId}:${folder.homeDirectory}`}>
                {folder.homeDirectory}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <Can permission="projects.manage">
        <RegisterBackupBoxForm projectId={projectId} />
        <CreateBackupBoxForm projectId={projectId} />
      </Can>
    </div>
  );
}
