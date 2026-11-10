import type { SharedPostgresDetail } from "~/features/app-databases/server/service";
import { Copy, Trash2 } from "lucide-react";
import { RESTORE_STATUS_LABELS } from "~/features/app-databases/app-database-status";
import { DatabasePlanButton } from "~/features/app-databases/components/DatabasePlanButton";
import { formatMoment } from "~/features/databases/backup-timeline";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { Card } from "~/ui/Card";
import { Spinner } from "~/ui/Spinner";

function targetText(restore: NonNullable<SharedPostgresDetail["restore"]>) {
  if (restore.targetType === "backup" && restore.backupLabel) {
    return `the backup ${restore.backupLabel}`;
  }
  return restore.targetTime
    ? formatMoment(restore.targetTime)
    : "the latest moment";
}

// Restore a copy → copy one app's database out of it → drop the copy.
export function RestoredCopyCard({ detail }: { detail: SharedPostgresDetail }) {
  const restore = detail.restore;
  if (!restore) return null;
  const owners = new Map(
    detail.databases.flatMap((row) =>
      row.kind === "app" && row.app ? [[row.name, row.app.name] as const] : [],
    ),
  );
  const drop = (
    <DatabasePlanButton
      request={{
        operation: "postgres.drop_restore",
        input: { instanceId: detail.id },
      }}
      label={
        <>
          <Trash2 />
          Drop the restored copy
        </>
      }
      variant="ghost"
      disabled={restore.status !== "ready"}
      confirmLabel="Drop copy"
      done="The restored copy is being removed."
    />
  );

  return (
    <Card
      brackets
      title={`Restored copy as of ${targetText(restore)}`}
      description={`${RESTORE_STATUS_LABELS[restore.status]}. It runs next to the live Postgres and changes nothing there.`}
      actions={restore.status === "ready" ? drop : null}
    >
      {restore.status === "restoring" || restore.status === "dropping" ? (
        <p className="text-fg-muted flex items-center gap-2 text-sm">
          <Spinner className="size-4" />
          {restore.status === "restoring"
            ? "Dokkr restores the backups on the server. Large databases take a while."
            : "Removing the copy."}
        </p>
      ) : null}
      {restore.status === "failed" ? (
        <p className="text-danger text-sm">
          {restore.error ?? "The restore failed."} Pick another moment and
          restore again.
        </p>
      ) : null}
      {restore.status === "ready" ? (
        <ul className="divide-line flex flex-col divide-y">
          {restore.databases.map((row) => {
            const app = owners.get(row.name);
            return (
              <li
                key={row.name}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-fg font-mono text-sm">{row.name}</span>
                  <span className="text-fg-subtle text-xs">
                    {formatBytes(row.sizeBytes)}
                    {app ? ` · ${app}'s database` : " · no app owns it now"}
                  </span>
                </span>
                {app ? (
                  <DatabasePlanButton
                    request={{
                      operation: "postgres.copy_database_from_restore",
                      input: { instanceId: detail.id, database: row.name },
                    }}
                    label={
                      <>
                        <Copy />
                        Copy {app}'s database from the restored copy
                      </>
                    }
                    confirmLabel="Copy database"
                    done={`Copying into a new database next to ${row.name}. It shows under Databases.`}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </Card>
  );
}
