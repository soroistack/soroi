import type { ServerListRow } from "~/features/servers/server-outputs";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Rocket, Server } from "lucide-react";
import { useLiveApps } from "~/features/apps/components/use-live-apps";
import { formatCents } from "~/features/billing/format-money";
import { useDokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import { Money } from "~/features/i18n/components/Money";
import { Msg } from "~/features/i18n/components/Msg";
import { useT } from "~/features/i18n/use-t";
import { ServerSummaryStrip } from "~/features/servers/components/ServerSummaryStrip";
import { ServerUsageBars } from "~/features/servers/components/ServerUsageBars";
import { StockWaitList } from "~/features/servers/components/StockWaitList";
import { serverLoad } from "~/features/servers/server-load";
import { serverDotStatus } from "~/features/servers/servers";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { buttonVariants } from "~/ui/button-variants";
import { CopyButton } from "~/ui/CopyButton";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";

type ServerRow = ServerListRow & {
  appCount: number;
  load: ReturnType<typeof serverLoad>;
};

const column = createDataTableColumns<ServerRow>();

function address(value: string | null, label: string) {
  if (!value) return <span className="text-fg-subtle">—</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <span className="max-w-[18ch] truncate">{value}</span>
      <CopyButton value={value} label={label} />
    </span>
  );
}

const columns = column.columns([
  column.accessor("name", {
    header: () => <Msg id="table.name" />,
    cell: (info) => {
      const count = info.row.original.appCount;
      return (
        <span className="inline-flex items-center gap-2">
          {info.getValue()}
          {count > 0 ? (
            <Badge>
              {count} {count === 1 ? "app" : "apps"}
            </Badge>
          ) : null}
        </span>
      );
    },
  }),
  column.accessor("status", {
    header: () => <Msg id="table.status" />,
    cell: (info) => <StatusDot status={serverDotStatus(info.getValue())} />,
  }),
  column.accessor((row) => row.serverType.name, {
    id: "type",
    header: () => <Msg id="table.type" />,
    cell: (info) => {
      const type = info.row.original.serverType;
      return (
        <span className="flex flex-col leading-tight">
          <span className="font-mono text-[0.8125rem] uppercase">
            {type.name}
          </span>
          <span className="text-fg-subtle text-xs">
            <Msg
              id="servers.serverList.vcpuGb"
              values={{ cores: type.cores, memoryGb: type.memoryGb }}
            />
          </span>
        </span>
      );
    },
  }),
  column.accessor((row) => row.load?.cpu.percent ?? null, {
    id: "usage",
    header: () => <Msg id="table.usage" />,
    enableSorting: false,
    cell: (info) => {
      const load = info.row.original.load;
      if (!load) return <span className="text-fg-subtle">—</span>;
      return <ServerUsageBars load={load} />;
    },
  }),
  column.accessor("city", {
    header: () => <Msg id="table.location" />,
    meta: { hideOnMobile: true },
    cell: (info) => (
      <span className="flex items-baseline gap-2">
        {info.getValue()}
        <span className="text-fg-subtle font-mono text-xs">
          {info.row.original.location}
        </span>
      </span>
    ),
  }),
  column.accessor("ipv4", {
    header: () => <Msg id="table.ipv4" />,
    enableSorting: false,
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => address(info.getValue(), "IPv4 address"),
  }),
  column.accessor("ipv6", {
    header: () => <Msg id="table.ipv6" />,
    enableSorting: false,
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => address(info.getValue(), "IPv6 address"),
  }),
  column.accessor("monthlyCents", {
    header: () => <Msg id="table.perMonth" />,
    meta: { mono: true, align: "end" },
    cell: (info) => {
      const cents = info.getValue();
      return cents === null ? "—" : <Money cents={cents} />;
    },
  }),
]);

export function ServerList() {
  const t = useT();
  const trpc = useTRPC();
  const { data: list } = useSuspenseQuery(trpc.servers.list.queryOptions());
  const { data: apps } = useSuspenseQuery(trpc.apps.list.queryOptions());
  // CPU and memory from the agents' heartbeats. The stack stream keeps them fresh.
  const { data: stack } = useSuspenseQuery(trpc.apps.stack.queryOptions());
  useLiveApps();
  const agentOf = new Map(
    stack.servers.map((server) => [server.id, server.appServer]),
  );
  const dokkr = useDokkrApp();
  const servers = list.map((server) => ({
    ...server,
    load: serverLoad(agentOf.get(server.id), server.status),
    appCount:
      apps.filter((app) => app.server?.id === server.id).length +
      (dokkr?.serverId === server.id ? 1 : 0),
  }));
  const launch = (
    <Link to="/servers/new" className={buttonVariants({ variant: "primary" })}>
      <Rocket />
      {t("servers.serverList.launchServer")}
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("servers.serverList.servers")}
        description={t("servers.serverList.cloudServersInYour")}
        actions={servers.length > 0 ? launch : undefined}
      />
      <StockWaitList />
      {servers.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Server}
            title={t("servers.serverList.noServersYet")}
            description={t("servers.serverList.launchAServerIn")}
            action={launch}
          />
        </GlassPanel>
      ) : (
        <>
          <ServerSummaryStrip servers={servers} />
          <DataTable
            caption={t("servers.serverList.servers")}
            columns={columns}
            data={servers}
            getRowId={(server) => server.id}
            rowLink={(server) => ({
              to: "/servers/$serverId",
              params: { serverId: server.id },
            })}
            initialSorting={[{ id: "name", desc: false }]}
          />
        </>
      )}
    </div>
  );
}
