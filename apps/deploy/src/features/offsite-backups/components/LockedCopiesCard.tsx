import { useSuspenseQuery } from "@tanstack/react-query";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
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
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.offsiteBackups.forInstance.queryOptions({ instanceId }),
  );

  return (
    <Card
      title="Locked copies"
      description={`Every night after ${String(NIGHTLY_HOUR_UTC).padStart(2, "0")}:00 UTC, Soroi Deploy copies each database, encrypted, to the locked backup bucket. Each copy is kept ${OFFSITE_RETENTION_DAYS} days, and nobody can delete it sooner, not even you.`}
    >
      {!data.configured ? (
        <Alert>
          The locked backup bucket is not set up, so no copies are made. Set the
          OFFSITE_* values in Soroi Deploy's .env.
        </Alert>
      ) : data.copies.length === 0 ? (
        <p className="text-fg-muted text-sm">
          No copy yet. The first one starts within 15 minutes of a database
          being ready.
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
                    Last copy failed: {copy.lastError}
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-4 text-[0.8125rem]">
                {copy.lastUploadedAt ? (
                  <span className="text-fg-muted">
                    Last copy <TimeAgo at={copy.lastUploadedAt} />
                    {copy.sizeBytes !== null
                      ? `, ${formatBytes(copy.sizeBytes)}`
                      : ""}
                    {`. ${copy.copiesKept} kept`}
                  </span>
                ) : (
                  <span className="text-fg-muted">No copy made yet</span>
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
