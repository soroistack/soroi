import type { UsageRow } from "~/features/billing/billing-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { formatCents } from "~/features/billing/format-money";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";

const column = createDataTableColumns<UsageRow>();

const columns = column.columns([
  column.accessor("label", { header: "Resource" }),
  column.accessor("running", {
    header: "State",
    meta: { hideOnMobile: true },
    cell: (info) =>
      info.getValue() ? (
        <Badge tone="ion">Running</Badge>
      ) : (
        <Badge>Removed</Badge>
      ),
  }),
  column.accessor("monthToDateCents", {
    header: "Month to date",
    meta: { align: "end", mono: true },
    cell: (info) => formatCents(info.getValue()),
  }),
  column.accessor("projectedCents", {
    header: "Projected",
    meta: { align: "end", mono: true, hideOnMobile: true },
    cell: (info) => formatCents(info.getValue()),
  }),
  column.accessor("monthlyCents", {
    header: "Monthly price",
    meta: { align: "end", mono: true, hideOnMobile: true },
    cell: (info) => formatCents(info.getValue()),
  }),
]);

export function UsageTable() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.billing.overview.queryOptions());

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-fg text-base font-semibold">Usage this month</h2>
      <DataTable
        caption="Usage this month"
        columns={columns}
        data={data.usage}
        getRowId={(row) => row.resourceRef}
        initialSorting={[{ id: "monthToDateCents", desc: true }]}
        empty="Nothing in orbit yet. Resources you create show up here with their cost."
      />
    </section>
  );
}
