import type { SharedPostgresDetail } from "~/features/app-databases/server/service";
import type { RestorePoint } from "~/features/databases/backup-timeline";
import { useState } from "react";
import { HardDriveDownload, History, KeyRound } from "lucide-react";
import { DatabasePlanButton } from "~/features/app-databases/components/DatabasePlanButton";
import {
  backupForTime,
  clampToWindow,
  formatMoment,
  restoreTargetOf,
  timelineSpan,
} from "~/features/databases/backup-timeline";
import { BackupTimeline } from "~/features/databases/components/BackupTimeline";
import { Card } from "~/ui/Card";

// The point-in-time window of the whole instance. A restore makes a side copy; nothing live changes.
export function SharedBackupsCard({
  detail,
}: {
  detail: SharedPostgresDetail;
}) {
  const window = detail.recoverableWindow;
  const span = timelineSpan(detail.backups, window);
  // Null means "the latest moment", which moves as WAL keeps arriving.
  const [point, setPoint] = useState<RestorePoint | null>(null);
  const latest = window ? Date.parse(window.latest) : null;
  const chosenTime =
    point?.kind === "time" ? point.time : point === null ? latest : null;
  const startsFrom =
    chosenTime === null ? null : backupForTime(detail.backups, chosenTime);
  const restoreOpen = detail.restore?.open ?? false;
  const ready = detail.status === "ready";

  const backupNow = (
    <DatabasePlanButton
      request={{
        operation: "postgres.backup_now",
        input: { instanceId: detail.id, type: "full" },
      }}
      label={
        <>
          <HardDriveDownload />
          Back up now
        </>
      }
      disabled={!ready || !detail.backupsOn}
      confirmLabel="Start backup"
      done="Backup started. It shows on the timeline when it ends."
    />
  );

  const resetAccess = (
    <DatabasePlanButton
      request={{
        operation: "postgres.reset_backup_access",
        input: { instanceId: detail.id },
      }}
      label={
        <>
          <KeyRound />
          {detail.backupsOn ? "Reset backup access" : "Turn on backups"}
        </>
      }
      variant={detail.backupsOn ? "ghost" : "primary"}
      disabled={!ready}
      confirmLabel={detail.backupsOn ? "Reset access" : "Turn on backups"}
      done="The server gets its new backup access. A fresh full backup follows when it is new."
    />
  );

  if (!detail.backupsOn) {
    return (
      <Card title="Backups" actions={resetAccess}>
        <p className="text-fg-muted text-sm">
          This Postgres is not backed up yet. Turn on backups to give the server
          its own backup storage account.
        </p>
      </Card>
    );
  }

  return (
    <Card
      title="Backups"
      description={
        window
          ? `Restore a copy as of any minute from ${formatMoment(window.earliest)} to ${formatMoment(window.latest)}. Weekly full, daily changes, WAL every few minutes. Kept ${detail.backupRetentionDays} days.`
          : "The first backup runs as soon as Postgres is ready."
      }
      actions={
        <>
          {resetAccess}
          {backupNow}
        </>
      }
    >
      {window && span && chosenTime !== null ? (
        <>
          <BackupTimeline
            backups={detail.backups}
            window={window}
            span={span}
            value={chosenTime}
            onChange={(time) =>
              setPoint({ kind: "time", time: clampToWindow(time, window) })
            }
            activeLabel={startsFrom?.label ?? null}
          />
          <div className="border-line flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-fg text-sm">
              Restore a copy as of{" "}
              <span className="font-mono">
                {point === null
                  ? "the latest moment"
                  : formatMoment(chosenTime)}
              </span>
              <span className="text-fg-muted">
                {" "}
                · the apps keep running on the live databases
              </span>
            </p>
            <DatabasePlanButton
              request={{
                operation: "postgres.restore_copy",
                input: {
                  instanceId: detail.id,
                  ...(point ? restoreTargetOf(point) : {}),
                },
              }}
              label={
                <>
                  <History />
                  Restore a copy
                </>
              }
              variant="primary"
              disabled={!ready || restoreOpen}
              confirmLabel="Restore a copy"
              done="Restoring a copy next to the live databases. It shows above when it is ready."
            />
          </div>
          {restoreOpen ? (
            <p className="text-fg-subtle text-[0.8125rem]">
              One restored copy at a time. Drop the current one first.
            </p>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
