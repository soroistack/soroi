import type { ProjectRow } from "~/features/admin/admin-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Can } from "~/features/admin/components/Can";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { buttonVariants } from "~/ui/button-variants";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { PageHeader } from "~/ui/PageHeader";

const column = createDataTableColumns<ProjectRow>();

const columns = column.columns([
  column.accessor("name", { header: "Name" }),
  column.accessor("purpose", {
    header: "Purpose",
    cell: (info) => <Badge>{info.getValue()}</Badge>,
  }),
  column.accessor("workspaceCount", {
    header: "Workspaces",
    meta: { mono: true, align: "end" },
    cell: (info) => `${info.getValue()} / ${info.row.original.maxWorkspaces}`,
  }),
  column.accessor("acceptsWorkspaces", {
    header: "New workspaces",
    cell: (info) =>
      info.getValue() ? (
        <Badge tone="ion">Accepting</Badge>
      ) : (
        <Badge>Closed</Badge>
      ),
  }),
  column.display({
    id: "token",
    header: "Token",
    meta: { hideOnMobile: true },
    cell: () => <Badge mono>set</Badge>,
  }),
]);

export function ProjectList() {
  const trpc = useTRPC();
  const { data: projects } = useSuspenseQuery(
    trpc.admin.projects.list.queryOptions(),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Project pool"
        description="Hetzner projects Orbit owns. New workspaces go to the least-loaded project that accepts them."
        meta={`${projects.length} projects`}
        actions={
          <Can permission="projects.manage">
            <Link
              to="/admin/projects/new"
              className={buttonVariants({ variant: "primary" })}
            >
              Add project
            </Link>
          </Can>
        }
      />
      <DataTable
        caption="Hetzner projects"
        columns={columns}
        data={projects}
        getRowId={(project) => project.id}
        rowLink={(project) => ({
          to: "/admin/projects/$projectId",
          params: { projectId: project.id },
        })}
        empty="No projects yet. Add one to start placing workspaces."
      />
    </div>
  );
}
