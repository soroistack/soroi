import type { PlatformOverview } from "~/features/admin/admin-types";
import { Link } from "@tanstack/react-router";
import { OverviewSection } from "~/features/admin/components/OverviewSection";
import { formatCents } from "~/features/billing/format-money";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { Badge } from "~/ui/Badge";
import { GlassPanel } from "~/ui/GlassPanel";

type Health = PlatformOverview["health"];

function minutes(ms: number) {
  return ms >= 3_600_000
    ? `${ms / 3_600_000} h`
    : `${Math.round(ms / 60_000)} min`;
}

function WorkspaceLink({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: string;
}) {
  return (
    <Link
      to="/admin/workspaces/$workspaceId"
      params={{ workspaceId }}
      className="text-fg hover:text-ion"
    >
      {children}
    </Link>
  );
}

export function OverviewHealth({ health }: { health: Health }) {
  const silent = [
    ...health.silentDatabases.map((entry) => ({
      id: entry.id,
      kind: "Managed database",
      name: entry.name,
      workspaceId: entry.workspaceId,
      lastHeartbeatAt: entry.lastHeartbeatAt,
    })),
    ...health.silentAppServers.map((entry) => ({
      id: entry.id,
      kind: "App server",
      name: entry.name,
      workspaceId: entry.workspaceId,
      lastHeartbeatAt: entry.lastHeartbeatAt,
    })),
  ];
  const overdueJobs = health.jobs.filter(
    (job) => job.overdue || job.lastOk === false,
  );

  return (
    <OverviewSection id="health" title="Health">
      <GlassPanel className="flex flex-wrap items-center gap-2 p-5 text-sm">
        <span className="text-fg">/api/health</span>
        <Badge tone={health.api.status === "ok" ? "ion" : "danger"}>
          {health.api.status === "ok" ? "Up" : "Down"}
        </Badge>
        <span className="text-fg-muted font-mono text-xs">
          database {health.api.database} · agent binary {health.api.agent}
        </span>
      </GlassPanel>
      <div className="grid gap-3 lg:grid-cols-2">
        <GlassPanel className="flex flex-col gap-3 p-5">
          <h3 className="text-fg text-sm font-medium">
            Agents not reporting{" "}
            <span className="text-fg-subtle font-mono text-xs">
              {silent.length}
            </span>
          </h3>
          {silent.length === 0 ? (
            <p className="text-fg-muted text-sm">
              Every agent reported in the last 5 minutes.
            </p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {silent.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap justify-between gap-2"
                >
                  <span>
                    <WorkspaceLink workspaceId={entry.workspaceId}>
                      {entry.name}
                    </WorkspaceLink>{" "}
                    <span className="text-fg-subtle text-xs">{entry.kind}</span>
                  </span>
                  <span className="text-danger font-mono text-xs">
                    {entry.lastHeartbeatAt ? (
                      <TimeAgo at={entry.lastHeartbeatAt} />
                    ) : (
                      "never"
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>
        <GlassPanel className="flex flex-col gap-3 p-5">
          <h3 className="text-fg text-sm font-medium">
            Failed deploys, 24 h{" "}
            <span className="text-fg-subtle font-mono text-xs">
              {health.failedDeployments.total}
            </span>
          </h3>
          {health.failedDeployments.recent.length === 0 ? (
            <p className="text-fg-muted text-sm">No deploy failed.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {health.failedDeployments.recent.map((deploy) => (
                <li
                  key={deploy.id}
                  className="flex flex-wrap justify-between gap-2"
                >
                  <span>
                    <WorkspaceLink workspaceId={deploy.workspaceId}>
                      {deploy.appName}
                    </WorkspaceLink>{" "}
                    <span className="text-fg-subtle font-mono text-xs">
                      #{deploy.number}
                    </span>
                  </span>
                  <span className="text-fg-muted font-mono text-xs">
                    {deploy.finishedAt ? (
                      <TimeAgo at={deploy.finishedAt} />
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>
        <GlassPanel className="flex flex-col gap-3 p-5">
          <h3 className="text-fg text-sm font-medium">
            Failed test restores, {health.failedTestRestores.windowDays} days{" "}
            <span className="text-fg-subtle font-mono text-xs">
              {health.failedTestRestores.total}
            </span>
          </h3>
          {health.failedTestRestores.recent.length === 0 ? (
            <p className="text-fg-muted text-sm">Every test restore passed.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {health.failedTestRestores.recent.map((restore) => (
                <li
                  key={restore.id}
                  className="flex flex-wrap justify-between gap-2"
                >
                  <WorkspaceLink workspaceId={restore.workspaceId}>
                    {restore.databaseName}
                  </WorkspaceLink>
                  <span className="text-danger font-mono text-xs">
                    {restore.finishedAt ? (
                      <TimeAgo at={restore.finishedAt} />
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>
        <GlassPanel className="flex flex-col gap-3 p-5">
          <h3 className="text-fg text-sm font-medium">Registrar balances</h3>
          {health.registrarBalances.length === 0 ? (
            <p className="text-fg-muted text-sm">Not checked yet.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {health.registrarBalances.map((balance) => (
                <li
                  key={balance.registrar}
                  className="flex flex-wrap justify-between gap-2"
                >
                  <span className="capitalize">{balance.registrar}</span>
                  <span className="flex items-center gap-2 font-mono text-xs tabular-nums">
                    {balance.lowSince ? <Badge tone="danger">Low</Badge> : null}
                    {formatCents(balance.balanceEurCents)} ·{" "}
                    <TimeAgo at={balance.checkedAt} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>
      </div>
      <GlassPanel className="overflow-x-auto p-5">
        <h3 className="text-fg mb-3 text-sm font-medium">
          Background jobs{" "}
          <span className="text-fg-subtle font-mono text-xs">
            {overdueJobs.length > 0
              ? `${overdueJobs.length} need a look`
              : "all on time"}
          </span>
        </h3>
        <table className="w-full text-sm">
          <thead className="text-fg-subtle text-left text-xs">
            <tr>
              <th className="pb-2 font-normal">Job</th>
              <th className="pb-2 font-normal">Every</th>
              <th className="pb-2 font-normal">Last run</th>
              <th className="pb-2 text-right font-normal">Result</th>
            </tr>
          </thead>
          <tbody>
            {health.jobs.map((job) => (
              <tr key={job.name} className="border-line border-t">
                <td className="py-2 font-mono text-xs">{job.name}</td>
                <td className="text-fg-muted py-2 font-mono text-xs">
                  {minutes(job.intervalMs)}
                </td>
                <td className="py-2 font-mono text-xs">
                  {job.lastFinishedAt ? (
                    <TimeAgo at={job.lastFinishedAt} />
                  ) : (
                    "never"
                  )}
                </td>
                <td className="py-2 text-right">
                  {job.lastOk === null ? (
                    <Badge>No run yet</Badge>
                  ) : job.lastOk === false ? (
                    <Badge tone="danger">Failed</Badge>
                  ) : job.overdue ? (
                    <Badge tone="flare">Overdue</Badge>
                  ) : (
                    <Badge tone="ion">OK</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassPanel>
    </OverviewSection>
  );
}
