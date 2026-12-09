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

const SHOWN_COPIES = 5;

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function DataCopiesCard({ appId }: { appId: string }) {
  const t = useT();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.offsiteBackups.forApp.queryOptions({ appId }),
  );
  const latest = data.latest;

  return (
    <Card
      title={t("offsiteBackups.dataCopiesCard.lockedCopiesOfThe")}
      description={`Every night after ${String(NIGHTLY_HOUR_UTC).padStart(2, "0")}:00 UTC, Soroi Deploy packs this folder, encrypts it and copies it to the locked backup bucket. SQLite files are copied during a pause of a few seconds. Each copy is kept ${OFFSITE_RETENTION_DAYS} days, and nobody can delete it sooner. Folders over ${formatBytes(data.maxBytes)} are skipped.`}
    >
      {!data.configured ? (
        <Alert>
          {t("offsiteBackups.dataCopiesCard.theLockedBackupBucket")}
        </Alert>
      ) : !latest ? (
        <p className="text-fg-muted text-sm">
          {t("offsiteBackups.dataCopiesCard.noCopyYetThe")}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-fg-muted text-sm">
              {t("offsiteBackups.dataCopiesCard.lastTry")}
              <TimeAgo at={latest.at} />
              {latest.status === "uploaded" && latest.sizeBytes !== null
                ? `, ${formatBytes(latest.sizeBytes)}`
                : ""}
              {`. ${data.copies.length} kept`}
            </span>
            <StatusDot
              status={
                latest.status === "failed"
                  ? "error"
                  : latest.status === "queued"
                    ? "starting"
                    : latest.status === "skipped"
                      ? "off"
                      : "running"
              }
              label={
                latest.status === "failed"
                  ? "Failed"
                  : latest.status === "queued"
                    ? "Copying"
                    : latest.status === "skipped"
                      ? "Skipped"
                      : "Copied"
              }
            />
          </div>
          {latest.error && latest.status !== "uploaded" ? (
            <p
              className={
                latest.status === "failed"
                  ? "text-danger text-sm"
                  : "text-fg-muted text-sm"
              }
            >
              {latest.error}
            </p>
          ) : null}
          {data.copies.length > 0 ? (
            <ul className="flex flex-col">
              {data.copies.slice(0, SHOWN_COPIES).map((copy) => (
                <li
                  key={copy.objectKey}
                  className="border-line flex flex-wrap items-center justify-between gap-3 border-b py-2 text-sm last:border-b-0"
                >
                  <span className="text-fg">
                    {t("offsiteBackups.dataCopiesCard.utc", {
                      value: DATE.format(copy.at),
                    })}
                  </span>
                  <span className="text-fg-muted font-mono text-xs break-all">
                    {copy.objectKey}
                  </span>
                  <span className="text-fg-muted">
                    {copy.sizeBytes !== null ? formatBytes(copy.sizeBytes) : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-fg-muted text-sm">
            {t("offsiteBackups.dataCopiesCard.toRestoreRun")}
            <code className="font-mono text-xs">
              {t("offsiteBackups.dataCopiesCard.pnpmDataCopyFetch")}
            </code>{" "}
            {t("offsiteBackups.dataCopiesCard.onTheSoroiDeploy")}
          </p>
        </div>
      )}
    </Card>
  );
}
