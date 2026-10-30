import type { RestorePoint } from "~/features/databases/backup-timeline";
import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  backupForTime,
  clampToWindow,
  formatMoment,
  timelineSpan,
} from "~/features/databases/backup-timeline";
import { BackupNowButton } from "~/features/databases/components/BackupNowButton";
import { BackupTimeline } from "~/features/databases/components/BackupTimeline";
import { RestoreDialog } from "~/features/databases/components/RestoreDialog";
import { TestRestoreHistory } from "~/features/databases/components/TestRestoreHistory";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { cn } from "~/ui/class-names";
import { GlassPanel } from "~/ui/GlassPanel";

const TYPE_LABELS = { full: "Full", diff: "Changes", incr: "Changes" } as const;

export function BackupsPanel({ database }: { database: DatabaseDetailData }) {
  const trpc = useTRPC();
  const { data: timeline } = useSuspenseQuery(
    trpc.databases.backups.queryOptions({ id: database.id }),
  );
  const window = timeline.recoverableWindow;
  const span = timelineSpan(timeline.backups, window);
  // Null means "the latest moment", which moves as WAL keeps arriving.
  const [point, setPoint] = useState<RestorePoint | null>(null);
  const latest = window ? Date.parse(window.latest) : null;
  const chosen: RestorePoint | null =
    point ?? (latest === null ? null : { kind: "time", time: latest });
  const chosenBackup =
    chosen?.kind === "backup"
      ? (timeline.backups.find((backup) => backup.label === chosen.label) ??
        null)
      : null;
  const chosenTime =
    chosen?.kind === "time"
      ? chosen.time
      : chosenBackup
        ? Date.parse(chosenBackup.stoppedAt)
        : null;
  const startsFrom =
    chosenBackup ??
    (chosenTime === null ? null : backupForTime(timeline.backups, chosenTime));
  const pointLabel =
    chosenBackup !== null
      ? `the backup of ${formatMoment(chosenBackup.stoppedAt)}`
      : chosenTime !== null
        ? formatMoment(chosenTime)
        : "";
  const newestFirst = [...timeline.backups].reverse();

  return (
    <div className="flex flex-col gap-4">
      <GlassPanel brackets className="flex flex-col gap-4 p-4 sm:p-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-fg text-base font-semibold">Backups</h2>
            <p className="text-fg-muted text-sm">
              {window
                ? `Restore to any minute from ${formatMoment(window.earliest)} to ${formatMoment(window.latest)}. Kept ${database.backupRetentionDays} days.`
                : "The first backup runs as soon as the database is ready."}
            </p>
          </div>
          <BackupNowButton database={database} />
        </header>
        {window && span && chosenTime !== null ? (
          <>
            <BackupTimeline
              backups={timeline.backups}
              window={window}
              span={span}
              value={chosenTime}
              onChange={(time) =>
                setPoint({ kind: "time", time: clampToWindow(time, window) })
              }
              activeLabel={startsFrom?.label ?? null}
            />
            <div className="text-fg-muted flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem]">
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="bg-ion inline-block h-3 w-0.5 rounded-full"
                />
                Full backup
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="bg-flare inline-block h-2 w-0.5 rounded-full"
                />
                Changes since the last full backup
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="bg-ion/40 inline-block h-1.5 w-4 rounded-full"
                />
                Restorable to the minute
              </span>
            </div>
            <div className="border-line flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-fg text-sm">
                Restore to <span className="font-mono">{pointLabel}</span>
                {startsFrom && chosenBackup === null ? (
                  <span className="text-fg-muted">
                    {" "}
                    · starts from the backup of{" "}
                    {formatMoment(startsFrom.stoppedAt)}
                  </span>
                ) : null}
              </p>
              {chosen ? (
                <RestoreDialog
                  database={database}
                  point={chosen}
                  pointLabel={pointLabel}
                />
              ) : null}
            </div>
          </>
        ) : null}
        {newestFirst.length > 0 ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-fg-muted text-sm">Or pick a backup</h3>
            <ul className="flex flex-col gap-1" aria-label="Backups">
              {newestFirst.map((backup) => {
                const selected = chosenBackup?.label === backup.label;
                return (
                  <li key={backup.label}>
                    <button
                      type="button"
                      disabled={backup.error}
                      aria-pressed={selected}
                      onClick={() =>
                        setPoint({ kind: "backup", label: backup.label })
                      }
                      className={cn(
                        "rounded-control hover:bg-raised/60 flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                        selected && "bg-ion/10 ring-ion/50 ring-1",
                      )}
                    >
                      <Badge
                        tone={
                          backup.error
                            ? "danger"
                            : backup.type === "full"
                              ? "ion"
                              : "flare"
                        }
                      >
                        {backup.error ? "Failed" : TYPE_LABELS[backup.type]}
                      </Badge>
                      <span className="text-fg font-mono">
                        {formatMoment(backup.stoppedAt)}
                      </span>
                      <span className="text-fg-muted ml-auto font-mono tabular-nums">
                        {backup.sizeBytes === null
                          ? ""
                          : formatBytes(backup.sizeBytes)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </GlassPanel>
      <TestRestoreHistory databaseId={database.id} />
    </div>
  );
}
