import type { SharedPostgresDetail } from "~/features/app-databases/server/service";
import { Link } from "@tanstack/react-router";
import { DATABASE_STATUS_VIEW } from "~/features/app-databases/app-database-status";
import { useT } from "~/features/i18n/use-t";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { Badge } from "~/ui/Badge";
import { Card } from "~/ui/Card";
import { StatusDot } from "~/ui/StatusDot";

export function SharedDatabasesCard({
  detail,
}: {
  detail: SharedPostgresDetail;
}) {
  const t = useT();
  return (
    <Card
      title={t("appDatabases.sharedDatabasesCard.databases")}
      description={t("appDatabases.sharedDatabasesCard.eachAppHasIts")}
    >
      {detail.databases.length === 0 ? (
        <p className="text-fg-muted text-sm">
          {t("appDatabases.sharedDatabasesCard.noDatabasesYet")}
        </p>
      ) : (
        <ul className="divide-line flex flex-col divide-y">
          {detail.databases.map((row) => {
            const view = DATABASE_STATUS_VIEW[row.status];
            return (
              <li
                key={row.id}
                className="grid gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7rem_6rem] sm:items-center"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-fg flex items-center gap-2 font-mono text-sm">
                    {row.name}
                    {row.kind === "copy" ? (
                      <Badge tone="plasma">
                        {t("appDatabases.sharedDatabasesCard.restoredCopy")}
                      </Badge>
                    ) : null}
                  </span>
                  <StatusDot
                    status={view.dot}
                    label={view.label}
                    showLabel
                    className="text-xs"
                  />
                </span>
                <span className="text-fg-muted text-sm">
                  {row.app ? (
                    <Link
                      to="/apps/$appId"
                      params={{ appId: row.app.id }}
                      search={{ tab: "database" }}
                      className="hover:text-fg underline-offset-4 hover:underline"
                    >
                      {row.app.name}
                    </Link>
                  ) : (
                    t("appDatabases.sharedDatabases.noApp")
                  )}
                </span>
                <span className="text-fg-muted font-mono text-sm tabular-nums">
                  {row.sizeBytes === null ? "—" : formatBytes(row.sizeBytes)}
                </span>
                <span className="text-fg-subtle font-mono text-xs tabular-nums">
                  {row.connections === null ? "" : `${row.connections} conn.`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
