import type { IpRow, IpServer } from "~/features/ips/ip-types";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Link2, MoreHorizontal, Trash2, Unlink } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { AssignIpDialog } from "~/features/ips/components/AssignIpDialog";
import { ReverseDnsCell } from "~/features/ips/components/ReverseDnsCell";
import { ipTypeLabel } from "~/features/ips/ips";
import { Badge } from "~/ui/Badge";
import { CopyButton } from "~/ui/CopyButton";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { DropdownMenu } from "~/ui/DropdownMenu";
import { IconButton } from "~/ui/IconButton";

export interface IpActions {
  assign: (ip: IpRow, serverId: string) => Promise<boolean>;
  unassign: (ip: IpRow) => Promise<boolean>;
  remove: (ip: IpRow) => Promise<boolean>;
  setReverseDns: (ip: IpRow, dnsPtr: string | null) => Promise<boolean>;
}

interface IpTableProps {
  caption: string;
  rows: IpRow[];
  servers: IpServer[];
  actions: IpActions;
}

const column = createDataTableColumns<IpRow>();

export function IpTable({ caption, rows, servers, actions }: IpTableProps) {
  const [assigning, setAssigning] = useState<IpRow | null>(null);

  // Columns hold the action callbacks, so they are built per instance.
  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("ip", {
          header: "Address",
          meta: { mono: true },
          cell: (info) => (
            <span className="flex items-center gap-1">
              <span className="break-all">{info.getValue()}</span>
              <CopyButton
                value={info.getValue()}
                label={`address ${info.getValue()}`}
              />
            </span>
          ),
        }),
        column.accessor("name", {
          header: "Name",
          meta: { hideOnMobile: true },
        }),
        column.accessor("type", {
          header: "Type",
          cell: (info) => <Badge mono>{ipTypeLabel(info.getValue())}</Badge>,
        }),
        column.accessor("location", {
          header: "Location",
          meta: { mono: true, hideOnMobile: true },
        }),
        column.accessor((ip) => ip.server?.name ?? "", {
          id: "server",
          header: "Server",
          cell: (info) => {
            const server = info.row.original.server;
            return server ? (
              <Link
                to="/servers/$serverId"
                params={{ serverId: server.id }}
                className="text-fg hover:text-ion transition-colors"
              >
                {server.name}
              </Link>
            ) : (
              <span className="text-fg-subtle">Unassigned</span>
            );
          },
        }),
        column.accessor((ip) => ip.reverseDns ?? "", {
          id: "reverseDns",
          header: "Reverse DNS",
          meta: { hideOnMobile: true },
          cell: (info) => (
            <ReverseDnsCell
              value={info.row.original.reverseDns}
              address={info.row.original.ip}
              onSave={(dnsPtr) =>
                actions.setReverseDns(info.row.original, dnsPtr)
              }
            />
          ),
        }),
        column.accessor((ip) => ip.monthlyCents ?? -1, {
          id: "price",
          header: "Per month",
          meta: { mono: true, align: "end" },
          cell: (info) => {
            const cents = info.row.original.monthlyCents;
            return cents === null ? "—" : formatCents(cents);
          },
        }),
        column.display({
          id: "actions",
          header: () => <span className="sr-only">Actions</span>,
          meta: { align: "end" },
          cell: (info) => {
            const ip = info.row.original;
            return (
              <DropdownMenu
                align="end"
                trigger={
                  <IconButton
                    size="sm"
                    label={`Actions for ${ip.ip}`}
                    icon={<MoreHorizontal />}
                  />
                }
                items={[
                  {
                    label: ip.server ? "Move to server" : "Assign to server",
                    icon: Link2,
                    onSelect: () => setAssigning(ip),
                  },
                  {
                    label: "Unassign",
                    icon: Unlink,
                    disabled: ip.server === null,
                    onSelect: () => void actions.unassign(ip),
                  },
                  { kind: "separator" },
                  {
                    label: "Delete IP",
                    icon: Trash2,
                    tone: "danger",
                    onSelect: () => void actions.remove(ip),
                  },
                ]}
              />
            );
          },
        }),
      ]),
    [actions],
  );

  return (
    <>
      <DataTable
        caption={caption}
        columns={columns}
        data={rows}
        getRowId={(ip) => ip.id}
        initialSorting={[{ id: "ip", desc: false }]}
      />
      {assigning ? (
        <AssignIpDialog
          ip={assigning}
          servers={servers}
          open
          onOpenChange={(next) => {
            if (!next) setAssigning(null);
          }}
          onAssign={(serverId) => actions.assign(assigning, serverId)}
        />
      ) : null}
    </>
  );
}
