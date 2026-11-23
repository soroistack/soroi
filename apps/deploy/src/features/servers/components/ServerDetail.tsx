import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { DangerZone } from "~/features/servers/components/DangerZone";
import { LiveMetricsPanel } from "~/features/servers/components/LiveMetricsPanel";
import { MetricsHistory } from "~/features/servers/components/MetricsHistory";
import { PowerMenu } from "~/features/servers/components/PowerMenu";
import { RenameServerDialog } from "~/features/servers/components/RenameServerDialog";
import { ServerAppsCard } from "~/features/servers/components/ServerAppsCard";
import { ServerBillingCard } from "~/features/servers/components/ServerBillingCard";
import { ServerNetworkCard } from "~/features/servers/components/ServerNetworkCard";
import { ServerPlanProgress } from "~/features/servers/components/ServerPlanProgress";
import { ServerSpecsCard } from "~/features/servers/components/ServerSpecsCard";
import {
  SERVER_STATUS_LABELS,
  serverDotStatus,
} from "~/features/servers/servers";
import { useTRPC } from "~/platform/trpc-client";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";

interface ServerDetailProps {
  serverId: string;
  planId: string | null;
  onPlanChange: (planId: string | null) => void;
}

export function ServerDetail({
  serverId,
  planId,
  onPlanChange,
}: ServerDetailProps) {
  const trpc = useTRPC();
  const { data: server } = useSuspenseQuery(
    trpc.servers.get.queryOptions({ id: serverId }),
  );
  const statusLabel = SERVER_STATUS_LABELS[server.status] ?? server.status;
  const own = server.own;
  const dot = serverDotStatus(server.status);

  return (
    <div className="flex flex-col gap-6">
      <Link
        to="/servers"
        className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 self-start text-sm"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Servers
      </Link>
      <PageHeader
        title={server.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusDot status={dot} />
            {statusLabel !== "Running" && statusLabel !== "Off" ? (
              <span className="text-fg-subtle text-sm">({statusLabel})</span>
            ) : null}
            {own ? (
              <span>Your server</span>
            ) : (
              <>
                <span>
                  {server.city}{" "}
                  <span className="text-fg-subtle font-mono text-xs">
                    {server.location}
                  </span>
                </span>
                <span className="font-mono text-sm uppercase">
                  {server.serverType.name}
                </span>
              </>
            )}
          </span>
        }
        meta={server.id}
        actions={
          <>
            <RenameServerDialog server={server} />
            {own ? null : (
              <PowerMenu server={server} onPlanStarted={onPlanChange} />
            )}
          </>
        }
      />
      {planId ? (
        <ServerPlanProgress
          serverId={server.id}
          planId={planId}
          onDone={() => onPlanChange(null)}
        />
      ) : null}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {own ? null : <LiveMetricsPanel server={server} />}
          <ServerAppsCard server={server} onPlanStarted={onPlanChange} />
          {own ? null : <MetricsHistory serverId={server.id} />}
        </div>
        <div className="flex flex-col gap-4">
          <ServerSpecsCard server={server} onPlanStarted={onPlanChange} />
          <ServerNetworkCard server={server} />
          {own ? null : <ServerBillingCard server={server} />}
        </div>
      </div>
      <DangerZone server={server} onPlanStarted={onPlanChange} />
    </div>
  );
}
