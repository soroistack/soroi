import type { PlatformOverview } from "~/features/admin/admin-types";
import { Link } from "@tanstack/react-router";
import { BackupBoxFill } from "~/features/admin/components/BackupBoxFill";
import { OverviewSection } from "~/features/admin/components/OverviewSection";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { Badge } from "~/ui/Badge";
import { GlassPanel } from "~/ui/GlassPanel";
import { Meter } from "~/ui/Meter";

type Infrastructure = PlatformOverview["infrastructure"];

function resourceSummary(
  resources: Infrastructure["projects"][number]["resources"],
) {
  const entries = Object.entries(resources).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  if (entries.length === 0) return "No resources";
  return entries
    .map(([kind, total]) => `${total} ${kind.replace(/_/g, " ")}`)
    .join(" · ");
}

export function OverviewInfrastructure({
  infrastructure,
}: {
  infrastructure: Infrastructure;
}) {
  const { projects, backupBoxes, objectStorage } = infrastructure;
  return (
    <OverviewSection
      id="infrastructure"
      title="Infrastructure"
      description="Rate-limit headroom is this process's view of each project's Cloud API budget."
    >
      {projects.length === 0 ? (
        <GlassPanel className="text-fg-muted p-5 text-sm">
          The project pool is empty.
        </GlassPanel>
      ) : null}
      <ul className="grid gap-3">
        {projects.map((project) => {
          const fill =
            project.maxWorkspaces > 0
              ? (project.workspaceCount / project.maxWorkspaces) * 100
              : 0;
          return (
            <li key={project.id}>
              <GlassPanel className="grid gap-4 p-5 md:grid-cols-[1.2fr_1fr_1fr]">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to="/admin/projects/$projectId"
                      params={{ projectId: project.id }}
                      className="text-fg hover:text-ion text-sm font-medium"
                    >
                      {project.name}
                    </Link>
                    <Badge>{project.purpose}</Badge>
                    {project.purpose === "workspaces" &&
                    !project.acceptsWorkspaces ? (
                      <Badge tone="flare">Closed</Badge>
                    ) : null}
                  </div>
                  <p className="text-fg-muted text-xs">
                    {resourceSummary(project.resources)}
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="text-fg-muted flex justify-between text-xs">
                    <span>Workspaces</span>
                    <span className="font-mono tabular-nums">
                      {project.workspaceCount} of {project.maxWorkspaces}
                    </span>
                  </div>
                  <Meter
                    value={fill}
                    label={`${project.name} workspace fill`}
                  />
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  <dt className="text-fg-muted">API headroom</dt>
                  <dd className="font-mono tabular-nums">
                    {project.rateLimit
                      ? `${project.rateLimit.remaining} / ${project.rateLimit.limit}`
                      : "No calls yet"}
                  </dd>
                  <dt className="text-fg-muted">Mirror sync</dt>
                  <dd className="font-mono tabular-nums">
                    {project.lastSyncedAt ? (
                      <TimeAgo at={project.lastSyncedAt} />
                    ) : (
                      "Never"
                    )}
                  </dd>
                  {project.rateLimit?.blockedUntil ? (
                    <>
                      <dt className="text-danger">Rate limited</dt>
                      <dd className="text-danger font-mono">
                        until{" "}
                        {project.rateLimit.blockedUntil
                          .toISOString()
                          .slice(11, 19)}{" "}
                        UTC
                      </dd>
                    </>
                  ) : null}
                </dl>
              </GlassPanel>
            </li>
          );
        })}
      </ul>
      <h3 className="text-fg text-sm font-medium">Backup boxes</h3>
      <BackupBoxFill boxes={backupBoxes} />
      <GlassPanel className="flex flex-wrap items-center gap-2 p-5 text-sm">
        <span className="text-fg">
          Object Storage for managed database backups
        </span>
        {objectStorage.configured ? (
          <Badge tone="ion">Configured</Badge>
        ) : (
          <Badge tone="danger">Not configured</Badge>
        )}
        <span className="text-fg-muted font-mono text-xs">
          {objectStorage.locations.length > 0
            ? objectStorage.locations.join(", ")
            : "no bucket locations"}
        </span>
      </GlassPanel>
    </OverviewSection>
  );
}
