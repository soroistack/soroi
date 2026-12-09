import type { SshKeyRow } from "~/features/ssh-keys/ssh-key-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { AddSshKeyDialog } from "~/features/ssh-keys/components/AddSshKeyDialog";
import { DeleteSshKeyButton } from "~/features/ssh-keys/components/DeleteSshKeyButton";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const createdFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "UTC",
});

const column = createDataTableColumns<SshKeyRow>();

const columns = column.columns([
  column.accessor("name", { header: "Name" }),
  column.accessor("algorithm", {
    header: "Type",
    meta: { hideOnMobile: true },
    cell: (info) => <Badge mono>{info.getValue() ?? "unknown"}</Badge>,
  }),
  column.accessor("fingerprint", {
    header: "Fingerprint",
    meta: { mono: true, hideOnMobile: true },
  }),
  column.accessor("createdAt", {
    header: "Created",
    meta: { mono: true },
    cell: (info) => createdFormat.format(info.getValue()),
  }),
  column.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    meta: { align: "end" },
    cell: (info) => <DeleteSshKeyButton sshKey={info.row.original} />,
  }),
]);

export function SshKeyList() {
  const trpc = useTRPC();
  const { data: keys } = useSuspenseQuery(trpc.sshKeys.list.queryOptions());

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="SSH keys"
        description="Public keys that Soroi Deploy puts on the servers you launch."
        meta={`${keys.length} ${keys.length === 1 ? "key" : "keys"}`}
        actions={keys.length > 0 ? <AddSshKeyDialog /> : undefined}
      />
      {keys.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={KeyRound}
            title="No SSH keys yet"
            description="Add a key to launch servers you can reach"
            action={<AddSshKeyDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption="SSH keys"
          columns={columns}
          data={keys}
          getRowId={(key) => key.id}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
