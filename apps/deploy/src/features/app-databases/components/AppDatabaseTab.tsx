import { Link } from "@tanstack/react-router";
import { ArrowRight, Database, Plus, RotateCw, Trash2 } from "lucide-react";
import { DATABASE_STATUS_VIEW } from "~/features/app-databases/app-database-status";
import { AppDatabaseCredentials } from "~/features/app-databases/components/AppDatabaseCredentials";
import { DatabaseAppSettings } from "~/features/app-databases/components/DatabaseAppSettings";
import { DatabasePlanButton } from "~/features/app-databases/components/DatabasePlanButton";
import { DatabaseSharingCard } from "~/features/app-databases/components/DatabaseSharingCard";
import { TunnelSnippets } from "~/features/app-databases/components/TunnelSnippets";
import { useAppDatabase } from "~/features/app-databases/components/use-app-database-reveal";
import { useT } from "~/features/i18n/use-t";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { StatusDot } from "~/ui/StatusDot";

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-fg-subtle text-xs">{label}</dt>
      <dd className="text-fg font-mono text-sm break-all">{value}</dd>
    </div>
  );
}

// The app's own Postgres on its server: connection facts, a one-time password, an SSH tunnel.
export function AppDatabaseTab({ appId }: { appId: string }) {
  const t = useT();
  const state = useAppDatabase(appId);
  const { data } = state;
  const database = data.database;
  const server = data.serverName ?? "its server";

  if (!database) {
    return (
      <div className="flex flex-col gap-4">
        <DatabaseSharingCard data={data} />
        <GlassPanel brackets>
          <EmptyState
            icon={Database}
            title={t("appDatabases.appDatabaseTab.noDatabaseYet")}
            description={`Give ${data.appName} its own Postgres database on ${server}. Free, backed up, and reachable only from apps on this server. Soroi Deploy sets DATABASE_URL for you.`}
            action={
              <DatabasePlanButton
                request={{ operation: "app.add_database", input: { appId } }}
                label={
                  <>
                    <Plus />
                    {t("appDatabases.appDatabaseTab.addADatabase")}
                  </>
                }
                variant="primary"
                confirmLabel={t("appDatabases.appDatabaseTab.addDatabase")}
                done="Postgres is on its way. The password shows here once."
              />
            }
          />
        </GlassPanel>
      </div>
    );
  }

  const view = DATABASE_STATUS_VIEW[database.status];
  return (
    <div className="flex flex-col gap-4">
      <AppDatabaseCredentials state={state} />
      <Card
        title={t("appDatabases.appDatabaseTab.postgresDatabase")}
        description={`On the shared Postgres of ${server}. Only apps on this server can connect.`}
        actions={
          data.instance ? (
            <Link
              to="/databases/shared/$instanceId"
              params={{ instanceId: data.instance.id }}
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              {t("appDatabases.appDatabaseTab.backupsAndRestore")}
              <ArrowRight />
            </Link>
          ) : null
        }
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <StatusDot status={view.dot} label={view.label} showLabel />
          {database.statusMessage ? (
            <span className="text-danger">{database.statusMessage}</span>
          ) : null}
          {data.instance?.status === "provisioning" ? (
            <span className="text-fg-muted">
              {t("appDatabases.appDatabaseTab.postgresStartsOnThe")}
            </span>
          ) : null}
        </div>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Fact
            label={t("appDatabases.appDatabaseTab.hostFromApps")}
            value={`${database.host}:${database.port}`}
          />
          <Fact
            label={t("appDatabases.appDatabaseTab.database")}
            value={database.name}
          />
          <Fact
            label={t("appDatabases.appDatabaseTab.user")}
            value={database.role}
          />
          <Fact
            label={t("appDatabases.appDatabaseTab.size")}
            value={
              database.sizeBytes === null
                ? "—"
                : formatBytes(database.sizeBytes)
            }
          />
          <Fact
            label={t("appDatabases.appDatabaseTab.connectionsNow")}
            value={
              database.connections === null ? "—" : String(database.connections)
            }
          />
          <Fact
            label={t("appDatabases.appDatabaseTab.lastBackup")}
            value={
              data.instance?.lastBackupAt
                ? data.instance.lastBackupAt
                    .toISOString()
                    .slice(0, 16)
                    .replace("T", " ")
                : data.instance?.backupsOn === false
                  ? "Backups off here"
                  : "None yet"
            }
          />
        </dl>
        <p className="text-fg-muted text-sm">
          {t("appDatabases.appDatabaseTab.theAppGets")}
          {database.envKeys.map((key, index) => (
            <span key={key}>
              {index > 0 ? ", " : ""}
              <code className="text-fg font-mono text-[0.8125rem]">{key}</code>
            </span>
          ))}
          {t("appDatabases.appDatabaseTab.theyShowAsKeys")}
        </p>
        <div className="border-line flex flex-wrap gap-2 border-t pt-4">
          <DatabasePlanButton
            request={{
              operation: "app.rotate_database_password",
              input: { appId },
            }}
            label={
              <>
                <RotateCw />
                {t("appDatabases.appDatabaseTab.rotatePassword")}
              </>
            }
            disabled={database.status !== "ready"}
            confirmLabel={t("appDatabases.appDatabaseTab.rotatePassword")}
            done="New password set. The app restarts with it. Reveal it once above."
          />
          <DatabasePlanButton
            request={{ operation: "app.remove_database", input: { appId } }}
            label={
              <>
                <Trash2 />
                {t("appDatabases.appDatabaseTab.deleteDatabase")}
              </>
            }
            variant="danger"
            disabled={data.sharing.usedBy.length > 0}
            confirmLabel={t("appDatabases.appDatabaseTab.deleteDatabase")}
            done="The database is being deleted. Backups keep it until they expire."
          />
        </div>
      </Card>

      <DatabaseSharingCard data={data} />

      <Card
        title={t("appDatabases.appDatabaseTab.connectFromYourComputer")}
        description={t("appDatabases.appDatabaseTab.postgresIsNotOpen")}
      >
        <DatabaseAppSettings settings={database.databaseApp} />
        <span className="text-fg-muted text-sm">
          {t("appDatabases.appDatabaseTab.orOpenATunnel")}
        </span>
        <TunnelSnippets snippets={database.tunnel} />
        <p className="text-fg-subtle text-[0.8125rem]">
          {t("appDatabases.appDatabaseTab.psqlAsksForThe")}
        </p>
      </Card>

      {data.copies.length > 0 ? (
        <Card
          title={t("appDatabases.appDatabaseTab.restoredCopies")}
          description={t("appDatabases.appDatabaseTab.copiedOutOfA")}
        >
          <ul className="divide-line flex flex-col divide-y">
            {data.copies.map((copy) => (
              <li
                key={copy.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-fg font-mono text-sm">{copy.name}</span>
                  <span className="text-fg-subtle text-xs">
                    {DATABASE_STATUS_VIEW[copy.status].label}
                    {copy.sizeBytes === null
                      ? ""
                      : ` · ${formatBytes(copy.sizeBytes)}`}
                  </span>
                </span>
                <DatabasePlanButton
                  request={{
                    operation: "app.remove_database",
                    input: { appId, database: copy.name },
                  }}
                  label={
                    <>
                      <Trash2 />
                      {t("appDatabases.appDatabaseTab.deleteCopy")}
                    </>
                  }
                  variant="ghost"
                  disabled={copy.status !== "ready" && copy.status !== "failed"}
                  confirmLabel={t("appDatabases.appDatabaseTab.deleteCopy")}
                  done="The copy is being deleted."
                />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
