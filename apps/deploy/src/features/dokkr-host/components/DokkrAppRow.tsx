import type { DokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import { DatabaseBackup } from "lucide-react";
import { useNow } from "~/features/databases/components/use-now";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { formatBytes } from "~/features/servers/format-metrics";
import { cn } from "~/ui/class-names";
import { StatusDot } from "~/ui/StatusDot";

interface DokkrAppRowProps {
  dokkr: DokkrApp;
  className?: string;
  highlighted?: boolean;
}

// Dokkr itself in a server's app list. It deploys from GitHub on its own, so it has no actions.
export function DokkrAppRow({
  dokkr,
  className,
  highlighted = false,
}: DokkrAppRowProps) {
  const format = useFormat();
  const t = useT();
  const now = useNow();
  const backup = dokkr.backup;
  return (
    <li
      aria-current={highlighted ? "true" : undefined}
      className={cn("flex flex-col gap-1.5", className)}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-fg text-sm font-medium">
          {t("dokkrHost.dokkrAppRow.soroiDeploy")}
        </span>
        <StatusDot
          status="running"
          label={t("dokkrHost.dokkrAppRow.running")}
          className="shrink-0"
        />
      </div>
      <p className="text-fg-subtle font-mono text-xs">
        {dokkr.build
          ? t("dokkrHost.dokkrAppRow.deployed", {
              commit: dokkr.build.commit,
              ago: format.ago(dokkr.build.deployedAt, now),
            })
          : t("dokkrHost.dokkrAppRow.devBuild")}{" "}
        · {formatBytes(dokkr.memoryBytes)}
      </p>
      <p className="text-fg-muted flex items-start gap-1.5 text-xs">
        <DatabaseBackup aria-hidden className="mt-px size-3.5 shrink-0" />
        <span>
          {!backup ? (
            t("dokkrHost.dokkrAppRow.noBackup")
          ) : backup.lastStatus === "failed" ? (
            <span className="text-danger">
              {t("dokkrHost.dokkrAppRow.lastBackupOfSoroi", {
                lastError: backup.lastError,
              })}
            </span>
          ) : backup.uploadedAt && backup.lockedUntil ? (
            t("dokkrHost.dokkrAppRow.backedUp", {
              ago: format.ago(backup.uploadedAt, now),
              day: format.day(backup.lockedUntil),
            })
          ) : (
            t("dokkrHost.dokkrAppRow.backingUp")
          )}
        </span>
      </p>
    </li>
  );
}
