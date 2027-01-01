import type {
  BackupListRow,
  DatabaseDetailData,
} from "~/features/databases/database-types";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { BackupNowButton } from "~/features/databases/components/BackupNowButton";
import { RestoreDialog } from "~/features/databases/components/RestoreDialog";
import { TestRestoreHistory } from "~/features/databases/components/TestRestoreHistory";
import { formatMoment } from "~/features/databases/restores";
import {
  NIGHTLY_HOUR_UTC,
  OFFSITE_RETENTION_DAYS,
} from "~/features/offsite-backups/offsite-backups";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { GlassPanel } from "~/ui/GlassPanel";

export function BackupsPanel({ database }: { database: DatabaseDetailData }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.databases.backups.queryOptions({ id: database.id }),
  );
  const [restoring, setRestoring] = useState<BackupListRow | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <GlassPanel brackets className="flex flex-col gap-4 p-4 sm:p-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-fg text-base font-semibold">Backups</h2>
            <p className="text-fg-muted text-sm">
              Every night after {String(NIGHTLY_HOUR_UTC).padStart(2, "0")}:00
              UTC, encrypted. Kept {OFFSITE_RETENTION_DAYS} days, and nobody can
              change or delete one sooner.
            </p>
          </div>
          <BackupNowButton database={database} />
        </header>
        {data.backups.length > 0 ? (
          <ul className="flex flex-col gap-1" aria-label="Backups">
            {data.backups.map((backup) => (
              <li
                key={backup.id}
                className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1 text-sm"
              >
                <span className="text-fg font-mono">
                  {formatMoment(backup.createdAt)}
                </span>
                {backup.status === "uploaded" ? (
                  <>
                    <span className="text-fg-muted font-mono tabular-nums">
                      {backup.sizeBytes === null
                        ? ""
                        : formatBytes(backup.sizeBytes)}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto"
                      aria-label={`Restore the backup of ${formatMoment(backup.createdAt)}`}
                      onClick={() => setRestoring(backup)}
                    >
                      <History />
                      Restore
                    </Button>
                  </>
                ) : backup.status === "queued" ? (
                  <span className="text-flare">Running</span>
                ) : (
                  <span className="text-danger">
                    Failed{backup.error ? `: ${backup.error}` : ""}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted text-sm">
            No backup yet. The first one starts soon after the database is
            ready.
          </p>
        )}
      </GlassPanel>
      <TestRestoreHistory databaseId={database.id} />
      {restoring ? (
        <RestoreDialog
          key={restoring.id}
          database={database}
          backup={restoring}
          onClose={() => setRestoring(null)}
        />
      ) : null}
    </div>
  );
}
