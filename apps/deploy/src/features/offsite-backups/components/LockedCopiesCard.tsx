import { useSuspenseQuery } from "@tanstack/react-query";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { useT } from "~/features/i18n/use-t";
import {
  NIGHTLY_HOUR_UTC,
  OFFSITE_RETENTION_DAYS,
} from "~/features/offsite-backups/offsite-backups";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Card } from "~/ui/Card";
import { StatusDot } from "~/ui/StatusDot";

export function LockedCopiesCard({ instanceId }: { instanceId: string }) {
  const t = useT();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.offsiteBackups.forInstance.queryOptions({ instanceId }),
  );

  return (
    <Card
      title={t("offsiteBackups.lockedCopiesCard.lockedCopies")}
      description={`Every night after ${String(NIGHTLY_HOUR_UTC).padStart(2, "0")}:00 UTC, Soroi Deploy copies each database, encrypted, to the locked backup bucket. Each copy is kept ${OFFSITE_RETENTION_DAYS} days, and nobody can delete it sooner, not even you.`}
    >
      {!data.configured ? (
        <Alert>
          {t("offsiteBackups.lockedCopiesCard.theLockedBackupBucket")}
        </Alert>
      ) : data.copies.length === 0 ? (
        <p className="text-fg-muted text-sm">
          {t("offsiteBackups.lockedCopiesCard.noCopyYetThe")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {data.copies.map((copy) => (
            <li
              key={copy.database}
              className="border-line flex flex-wrap items-center justify-between gap-3 border-b py-2.5 last:border-b-0"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-fg font-mono text-sm">
                  {copy.database}
                </span>
                {copy.lastStatus === "failed" && copy.lastError ? (
                  <span className="text-danger text-[0.8125rem]">
                    {t("offsiteBackups.lockedCopiesCard.lastCopyFailed", {
                      lastError: copy.lastError,
                    })}
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-4 text-[0.8125rem]">
                {copy.lastUploadedAt ? (
                  <span className="text-fg-muted">
                    {t("offsiteBackups.lockedCopiesCard.lastCopy")}
                    <TimeAgo at={copy.lastUploadedAt} />
                    {copy.sizeBytes !== null
                      ? `, ${formatBytes(copy.sizeBytes)}`
                      : ""}
                    {`. ${copy.copiesKept} kept`}
                  </span>
                ) : (
                  <span className="text-fg-muted">
                    {t("offsiteBackups.lockedCopiesCard.noCopyMadeYet")}
                  </span>
                )}
                <StatusDot
                  status={
                    copy.lastStatus === "failed"
                      ? "error"
                      : copy.lastStatus === "queued"
                        ? "starting"
                        : "running"
                  }
                  label={
                    copy.lastStatus === "failed"
                      ? "Failed"
                      : copy.lastStatus === "queued"
                        ? "Copying"
                        : "Copied"
                  }
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
