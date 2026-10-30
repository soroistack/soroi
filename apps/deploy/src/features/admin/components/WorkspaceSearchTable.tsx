import type { WorkspaceTableRow } from "~/features/admin/admin-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { WorkspaceStatusBadge } from "~/features/admin/components/WorkspaceStatusBadge";
import { formatCents } from "~/features/billing/format-money";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { Input } from "~/ui/Input";

const column = createDataTableColumns<WorkspaceTableRow>();

const CARD_LABELS = {
  none: { label: "No card", tone: "neutral" },
  active: { label: "Card", tone: "ion" },
  failed: { label: "Card failed", tone: "danger" },
} as const;

const columns = column.columns([
  column.accessor("name", { header: "Workspace" }),
  column.accessor("ownerEmail", {
    header: "Owner",
    cell: (info) => info.getValue() ?? "No owner",
  }),
  column.accessor("createdAt", {
    header: "Created",
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => info.getValue().toISOString().slice(0, 10),
  }),
  column.accessor("cardStatus", {
    header: "Card",
    meta: { hideOnMobile: true },
    cell: (info) => {
      const card = CARD_LABELS[info.getValue()];
      return <Badge tone={card.tone}>{card.label}</Badge>;
    },
  }),
  column.accessor("projectedCents", {
    header: "Projected month",
    meta: { mono: true, align: "end" },
    cell: (info) => formatCents(info.getValue()),
  }),
  column.accessor("resourceCount", {
    header: "Resources",
    meta: { mono: true, align: "end", hideOnMobile: true },
  }),
  column.accessor("status", {
    header: "Status",
    cell: (info) => <WorkspaceStatusBadge status={info.getValue()} />,
  }),
]);

export function WorkspaceSearchTable({ q }: { q: string | undefined }) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(
    trpc.admin.workspaceTable.queryOptions({ q }),
  );

  return (
    <div className="flex flex-col gap-3">
      <form
        role="search"
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("q");
          const next = typeof value === "string" ? value.trim() : "";
          void navigate({
            to: "/admin",
            search: { q: next === "" ? undefined : next },
          });
        }}
      >
        <label htmlFor="workspace-search" className="sr-only">
          Search workspaces
        </label>
        <Input
          key={q ?? ""}
          id="workspace-search"
          name="q"
          type="search"
          defaultValue={q ?? ""}
          placeholder="Workspace name or owner email"
          className="w-full sm:w-80"
        />
        <Button type="submit">Search</Button>
        <span className="text-fg-subtle font-mono text-xs tabular-nums">
          {data.rows.length === data.limit
            ? `First ${data.limit} shown`
            : `${data.rows.length} shown`}
        </span>
      </form>
      <DataTable
        caption="Workspaces"
        columns={columns}
        data={data.rows}
        getRowId={(row) => row.id}
        rowLink={(row) => ({
          to: "/admin/workspaces/$workspaceId",
          params: { workspaceId: row.id },
        })}
        empty={q ? `No workspace matches "${q}".` : "No workspaces yet."}
      />
    </div>
  );
}
