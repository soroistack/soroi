import { Link } from "@tanstack/react-router";
import { ArrowRight, Database, Plus, RotateCw, Trash2 } from "lucide-react";
import { DATABASE_STATUS_VIEW } from "~/features/app-databases/app-database-status";
import { AppDatabaseCredentials } from "~/features/app-databases/components/AppDatabaseCredentials";
import { DatabaseAppSettings } from "~/features/app-databases/components/DatabaseAppSettings";
import { DatabasePlanButton } from "~/features/app-databases/components/DatabasePlanButton";
import { DatabaseSharingCard } from "~/features/app-databases/components/DatabaseSharingCard";
import { TunnelSnippets } from "~/features/app-databases/components/TunnelSnippets";
import { useAppDatabase } from "~/features/app-databases/components/use-app-database-reveal";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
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
  const state = useAppDatabase(appId);
  const canManage = useCanManage();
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
            title="No database yet"
            description={`Give ${data.appName} its own Postgres database on ${server}. Free, backed up, and reachable only from apps on this server. Soroi Deploy sets DATABASE_URL for you.`}
            action={
              <ManagersOnly note="An owner or admin can add it.">
                <DatabasePlanButton
                  request={{ operation: "app.add_database", input: { appId } }}
                  label={
                    <>
                      <Plus />
                      Add a database
                    </>
                  }
                  variant="primary"
                  confirmLabel="Add database"
                  done="Postgres is on its way. The password shows here once."
                />
              </ManagersOnly>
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
        title="Postgres database"
        description={`On the shared Postgres of ${server}. Only apps on this server can connect.`}
        actions={
          data.instance ? (
            <Link
              to="/databases/shared/$instanceId"
              params={{ instanceId: data.instance.id }}
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              Backups and restore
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
              Postgres starts on the server in a minute or two.
            </span>
          ) : null}
        </div>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Fact
            label="Host (from apps)"
            value={`${database.host}:${database.port}`}
          />
          <Fact label="Database" value={database.name} />
          <Fact label="User" value={database.role} />
          <Fact
            label="Size"
            value={
              database.sizeBytes === null
                ? "—"
                : formatBytes(database.sizeBytes)
            }
          />
          <Fact
            label="Connections now"
            value={
              database.connections === null ? "—" : String(database.connections)
            }
          />
          <Fact
            label="Last backup"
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
          The app gets{" "}
          {database.envKeys.map((key, index) => (
            <span key={key}>
              {index > 0 ? ", " : ""}
              <code className="text-fg font-mono text-[0.8125rem]">{key}</code>
            </span>
          ))}
          . They show as keys in the Environment tab.
        </p>
        <div className="border-line flex flex-wrap gap-2 border-t pt-4">
          <ManagersOnly>
            <DatabasePlanButton
              request={{
                operation: "app.rotate_database_password",
                input: { appId },
              }}
              label={
                <>
                  <RotateCw />
                  Rotate password
                </>
              }
              disabled={database.status !== "ready"}
              confirmLabel="Rotate password"
              done="New password set. The app restarts with it. Reveal it once above."
            />
          </ManagersOnly>
          <DatabasePlanButton
            request={{ operation: "app.remove_database", input: { appId } }}
            label={
              <>
                <Trash2 />
                Delete database
              </>
            }
            variant="danger"
            disabled={data.sharing.usedBy.length > 0}
            confirmLabel="Delete database"
            done="The database is being deleted. Backups keep it until they expire."
          />
        </div>
      </Card>

      <DatabaseSharingCard data={data} />

      <Card
        title="Connect from your computer"
        description="Postgres is not open to the internet. You reach it over SSH with your server key."
      >
        <DatabaseAppSettings settings={database.databaseApp} />
        <span className="text-fg-muted text-sm">
          Or open a tunnel for psql or dbee:
        </span>
        <TunnelSnippets snippets={database.tunnel} />
        <p className="text-fg-subtle text-[0.8125rem]">
          psql asks for the password. For dbee, put it in place of PASSWORD.{" "}
          {canManage
            ? "Reveal it once above, or rotate it to get a new one."
            : "An owner or admin can give you the password."}
        </p>
      </Card>

      {data.copies.length > 0 ? (
        <Card
          title="Restored copies"
          description="Copied out of a backup. The app still uses its own database: point DATABASE_URL at a copy, or copy rows back yourself."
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
                      Delete copy
                    </>
                  }
                  variant="ghost"
                  disabled={copy.status !== "ready" && copy.status !== "failed"}
                  confirmLabel="Delete copy"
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
