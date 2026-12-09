import type { SshKeyRow } from "~/features/ssh-keys/ssh-key-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { Msg } from "~/features/i18n/components/Msg";
import { useT } from "~/features/i18n/use-t";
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
  column.accessor("name", { header: () => <Msg id="table.name" /> }),
  column.accessor("algorithm", {
    header: () => <Msg id="table.type" />,
    meta: { hideOnMobile: true },
    cell: (info) => <Badge mono>{info.getValue() ?? "unknown"}</Badge>,
  }),
  column.accessor("fingerprint", {
    header: () => <Msg id="table.fingerprint" />,
    meta: { mono: true, hideOnMobile: true },
  }),
  column.accessor("createdAt", {
    header: () => <Msg id="table.created" />,
    meta: { mono: true },
    cell: (info) => createdFormat.format(info.getValue()),
  }),
  column.display({
    id: "actions",
    header: () => (
      <span className="sr-only">
        <Msg id="sshKeys.sshKeyList.actions" />
      </span>
    ),
    meta: { align: "end" },
    cell: (info) => <DeleteSshKeyButton sshKey={info.row.original} />,
  }),
]);

export function SshKeyList() {
  const t = useT();
  const trpc = useTRPC();
  const { data: keys } = useSuspenseQuery(trpc.sshKeys.list.queryOptions());

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("sshKeys.sshKeyList.sshKeys")}
        description={t("sshKeys.sshKeyList.publicKeysThatSoroi")}
        meta={t("counts.keys", { count: keys.length })}
        actions={keys.length > 0 ? <AddSshKeyDialog /> : undefined}
      />
      {keys.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={KeyRound}
            title={t("sshKeys.sshKeyList.noSshKeysYet")}
            description={t("sshKeys.sshKeyList.addAKeyTo")}
            action={<AddSshKeyDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption={t("sshKeys.sshKeyList.sshKeys")}
          columns={columns}
          data={keys}
          getRowId={(key) => key.id}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
