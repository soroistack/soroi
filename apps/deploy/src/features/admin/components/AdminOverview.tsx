import { useSuspenseQuery } from "@tanstack/react-query";
import { OverviewActivity } from "~/features/admin/components/OverviewActivity";
import { OverviewHealth } from "~/features/admin/components/OverviewHealth";
import { OverviewInfrastructure } from "~/features/admin/components/OverviewInfrastructure";
import { OverviewMoney } from "~/features/admin/components/OverviewMoney";
import { OverviewPeople } from "~/features/admin/components/OverviewPeople";
import { StatTile } from "~/features/admin/components/StatTile";
import { formatCents } from "~/features/billing/format-money";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { useTRPC } from "~/platform/trpc-client";
import { PageHeader } from "~/ui/PageHeader";

export function AdminOverview({ q }: { q: string | undefined }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.admin.overview.queryOptions());
  const { users, workspaces, money } = data;

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Ground control"
        description="Every person, workspace, euro and project on the platform."
        meta={
          <span className="font-mono text-xs">
            Updated <TimeAgo at={data.generatedAt} />
          </span>
        }
      />
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          brackets
          label="Users"
          value={users.total}
          hint={`+${users.last7Days} in 7 days · +${users.last30Days} in 30`}
        />
        <StatTile
          label="Workspaces"
          value={workspaces.total}
          hint={`${workspaces.withCard} with a card · ${workspaces.suspended} suspended`}
        />
        <StatTile
          label="Revenue this month"
          value={formatCents(money.monthToDateCents)}
          hint={`Projected ${formatCents(money.projectedCents)}`}
        />
        <StatTile
          label="Margin this month"
          value={formatCents(money.margin.marginCents)}
          hint={`Hetzner cost ${formatCents(money.margin.costCents)}`}
        />
      </dl>
      <OverviewPeople overview={data} q={q} />
      <OverviewMoney money={money} />
      <OverviewInfrastructure infrastructure={data.infrastructure} />
      <OverviewHealth health={data.health} />
      <OverviewActivity activity={data.activity} />
    </div>
  );
}
