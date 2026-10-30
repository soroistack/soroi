import { useSuspenseQuery } from "@tanstack/react-query";
import { DomainOperatorPanel } from "~/features/domains/components/DomainOperatorPanel";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

export function AdminOverview() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.admin.overview.queryOptions());
  const stats = [
    { label: "Hetzner projects", value: data.projects.total },
    {
      label: "Projects taking new workspaces",
      value: data.projects.acceptingWorkspaces,
    },
    { label: "Active workspaces", value: data.workspaces.active },
    { label: "Suspended workspaces", value: data.workspaces.suspended },
    { label: "Workspaces not yet placed", value: data.workspaces.unplaced },
  ];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Ground control"
        description="The project pool and every workspace on the platform."
      />
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((stat, index) => (
          <GlassPanel
            key={stat.label}
            brackets={index === 0}
            className="flex flex-col gap-2 p-5"
          >
            <dt className="text-fg-muted text-sm">{stat.label}</dt>
            <dd className="font-display text-[2.25rem] leading-none font-medium tabular-nums">
              {stat.value}
            </dd>
          </GlassPanel>
        ))}
      </dl>
      <DomainOperatorPanel />
    </div>
  );
}
