import type { WorkspaceRow } from "~/features/admin/admin-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { WorkspaceStatusBadge } from "~/features/admin/components/WorkspaceStatusBadge";
import { useTRPC } from "~/platform/trpc-client";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { PageHeader } from "~/ui/PageHeader";

const column = createDataTableColumns<WorkspaceRow>();

const columns = column.columns([
  column.accessor("name", { header: "Workspace" }),
  column.accessor("ownerEmail", {
    header: "Owner",
    cell: (info) => info.getValue() ?? "No owner",
  }),
  column.accessor("status", {
    header: "Status",
    cell: (info) => <WorkspaceStatusBadge status={info.getValue()} />,
  }),
  column.accessor("projectName", {
    header: "Project",
    meta: { hideOnMobile: true },
    cell: (info) => info.getValue() ?? "Not placed",
  }),
  column.accessor("createdAt", {
    header: "Created",
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => info.getValue().toISOString().slice(0, 10),
  }),
]);

export function AdminWorkspaceList() {
  const trpc = useTRPC();
  const { data: workspaces } = useSuspenseQuery(
    trpc.admin.workspaces.list.queryOptions(),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Workspaces"
        description="Every tenant on the platform."
        meta={`${workspaces.length} workspaces`}
      />
      <DataTable
        caption="Workspaces"
        columns={columns}
        data={workspaces}
        getRowId={(workspace) => workspace.id}
        rowLink={(workspace) => ({
          to: "/admin/workspaces/$workspaceId",
          params: { workspaceId: workspace.id },
        })}
        empty="No workspaces yet."
      />
    </div>
  );
}
