import type { LogFilters } from "~/features/app-logs/app-logs";
import type { AppTab } from "~/features/apps/components/app-tabs";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ExternalLink,
  GitBranch,
  HardDrive,
  Server,
} from "lucide-react";
import { AppDatabaseTab } from "~/features/app-databases/components/AppDatabaseTab";
import { LogsTab } from "~/features/app-logs/components/LogsTab";
import {
  appDiskLine,
  appStateView,
  liveUrls,
  repoUrl,
} from "~/features/apps/components/app-status";
import { AppActions } from "~/features/apps/components/AppActions";
import { DeploymentPanel } from "~/features/apps/components/DeploymentPanel";
import { DeployMethodTab } from "~/features/apps/components/DeployMethodTab";
import { DeploysTab } from "~/features/apps/components/DeploysTab";
import { DomainsTab } from "~/features/apps/components/DomainsTab";
import { EnvTab } from "~/features/apps/components/EnvTab";
import { MetricsTab } from "~/features/apps/components/MetricsTab";
import { MoveProgress } from "~/features/apps/components/MoveProgress";
import { SettingsTab } from "~/features/apps/components/SettingsTab";
import { SshTab } from "~/features/apps/components/SshTab";
import { useTRPC } from "~/platform/trpc-client";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";
import { Tabs } from "~/ui/Tabs";

interface AppDetailProps {
  appId: string;
  tab: AppTab;
  deploymentId: string | null;
  onTabChange: (tab: AppTab) => void;
  onDeploymentChange: (deploymentId: string | null) => void;
  logFilters: LogFilters;
  onLogFiltersChange: (change: Partial<LogFilters>) => void;
}

export function AppDetail({
  appId,
  tab,
  deploymentId,
  onTabChange,
  onDeploymentChange,
  logFilters,
  onLogFiltersChange,
}: AppDetailProps) {
  const trpc = useTRPC();
  const { data: app } = useSuspenseQuery(
    trpc.apps.get.queryOptions({ id: appId }),
  );
  const urls = liveUrls(app.domains);
  const disk = appDiskLine(app.live);
  const repoHref = repoUrl(app.gitProvider, app.repo);

  return (
    <div className="flex flex-col gap-6">
      <Link
        to="/apps"
        className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 self-start text-sm"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Apps
      </Link>
      <PageHeader
        title={app.name}
        description={
          <span className="flex flex-col gap-2">
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <StatusDot
                status={appStateView(app).dot}
                label={appStateView(app).label}
              />
              {app.server ? (
                <Link
                  to="/servers/$serverId"
                  params={{ serverId: app.server.id }}
                  className="hover:text-fg inline-flex items-center gap-1.5 text-sm"
                >
                  <Server aria-hidden className="size-3.5" />
                  {app.server.name}
                </Link>
              ) : null}
              {disk ? (
                <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
                  <HardDrive aria-hidden className="size-3.5" />
                  {disk}
                </span>
              ) : null}
              {app.repo ? (
                <a
                  href={repoHref ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-fg inline-flex items-center gap-1.5 font-mono text-[0.8125rem]"
                >
                  <GitBranch aria-hidden className="size-3.5" />
                  {app.repo}
                  {app.branch ? (
                    <span className="text-fg-subtle">· {app.branch}</span>
                  ) : null}
                </a>
              ) : null}
              {app.sourceMode === "image" ? (
                <span className="text-sm">
                  {app.deployOnPush
                    ? "Deploys images from CI"
                    : "Runs CI images you deploy"}
                </span>
              ) : app.deployOnPush ? null : (
                <span className="text-sm">Deploys by hand</span>
              )}
            </span>
            {urls.length > 0 ? (
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {urls.map((entry) => (
                  <a
                    key={entry.domain}
                    href={entry.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-fg hover:text-ion inline-flex items-center gap-1.5 font-mono text-sm"
                  >
                    {entry.domain}
                    <ExternalLink aria-hidden className="size-3.5" />
                    {entry.active ? null : (
                      <span className="text-fg-subtle font-sans text-xs">
                        waiting for DNS
                      </span>
                    )}
                  </a>
                ))}
              </span>
            ) : null}
          </span>
        }
        actions={
          <AppActions
            app={app}
            onDeployStarted={(id) => {
              onTabChange("deploys");
              onDeploymentChange(id);
            }}
          />
        }
      />
      <MoveProgress app={app} />
      {deploymentId ? (
        <DeploymentPanel
          deploymentId={deploymentId}
          provider={app.gitProvider}
          repo={app.repo}
          onClose={() => onDeploymentChange(null)}
        />
      ) : null}
      <Tabs<AppTab>
        value={tab}
        onValueChange={onTabChange}
        tabs={[
          {
            value: "deploys",
            label: "Deploys",
            content: (
              <DeploysTab
                app={app}
                selectedId={deploymentId}
                onOpen={onDeploymentChange}
              />
            ),
          },
          {
            value: "logs",
            label: "Logs",
            content: (
              <LogsTab
                app={app}
                filters={logFilters}
                onFiltersChange={onLogFiltersChange}
              />
            ),
          },
          {
            value: "settings",
            label: "Settings",
            content: <SettingsTab app={app} />,
          },
          {
            value: "environment",
            label: `Environment${app.env.length > 0 ? ` (${app.env.length})` : ""}`,
            content: <EnvTab app={app} />,
          },
          {
            value: "database",
            label: "Database",
            content: <AppDatabaseTab appId={app.id} />,
          },
          {
            value: "domains",
            label: "Domains",
            content: <DomainsTab app={app} />,
          },
          {
            value: "ci",
            label: "Deploy method",
            content: <DeployMethodTab app={app} />,
          },
          {
            value: "metrics",
            label: "Metrics",
            content: <MetricsTab app={app} />,
          },
          { value: "ssh", label: "SSH", content: <SshTab app={app} /> },
        ]}
      />
    </div>
  );
}
