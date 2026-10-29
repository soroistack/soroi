import type { PlacementGroupRow } from "~/features/placement-groups/placement-group-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Boxes } from "lucide-react";
import { CreatePlacementGroupDialog } from "~/features/placement-groups/components/CreatePlacementGroupDialog";
import { DeletePlacementGroupButton } from "~/features/placement-groups/components/DeletePlacementGroupButton";
import { MAX_SERVERS_PER_GROUP } from "~/features/placement-groups/placement-groups";
import { useTRPC } from "~/platform/trpc-client";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const createdFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "UTC",
});

const column = createDataTableColumns<PlacementGroupRow>();

const columns = column.columns([
  column.accessor("name", { header: "Name" }),
  column.accessor("serverCount", {
    header: "Servers",
    cell: (info) => {
      const { members, serverCount } = info.row.original;
      if (serverCount === 0) {
        return <span className="text-fg-subtle">None</span>;
      }
      const names = members.map((member) => member.name).join(", ");
      return (
        <span>
          <span className="font-mono tabular-nums">
            {serverCount}/{MAX_SERVERS_PER_GROUP}
          </span>
          {names ? <span className="text-fg-muted"> · {names}</span> : null}
        </span>
      );
    },
  }),
  column.accessor("createdAt", {
    header: "Created",
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => createdFormat.format(info.getValue()),
  }),
  column.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    meta: { align: "end" },
    cell: (info) => <DeletePlacementGroupButton group={info.row.original} />,
  }),
]);

export function PlacementGroupList() {
  const trpc = useTRPC();
  const { data: groups } = useSuspenseQuery(
    trpc.placementGroups.list.queryOptions(),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Placement groups"
        description={`Servers in one spread group run on different physical hosts. Up to ${MAX_SERVERS_PER_GROUP} servers per group. Free.`}
        meta={`${groups.length} ${groups.length === 1 ? "group" : "groups"}`}
        actions={groups.length > 0 ? <CreatePlacementGroupDialog /> : undefined}
      />
      {groups.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Boxes}
            title="No placement groups yet"
            description="Spread replicas across hosts so one hardware fault takes down only one"
            action={<CreatePlacementGroupDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption="Placement groups"
          columns={columns}
          data={groups}
          getRowId={(group) => group.id}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
