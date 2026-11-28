import type { OrderStatus } from "./orders-data";
import { useState } from "react";
import {
  Button,
  DataTable,
  EmptyState,
  FilterSelect,
  Page,
  PageHeader,
  PageTabs,
  SearchInput,
  SegmentedControl,
  toast,
} from "@kaarel/admin-ui";
import {
  Check,
  Copy,
  Download,
  ListFilter,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import { orderColumns } from "./orders-columns";
import { orders } from "./orders-data";

type Tab = "all" | "open" | "action" | "refunded";

const tabStatuses: Record<Tab, readonly OrderStatus[] | null> = {
  all: null,
  open: ["pending", "paid"],
  action: ["pending"],
  refunded: ["refunded"],
};

export function OrdersPage() {
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<OrderStatus | "any">("any");
  const [range, setRange] = useState("30d");
  const [view, setView] = useState<"table" | "board">("table");

  const needle = query.trim().toLowerCase();
  const allowed = tabStatuses[tab];
  const rows = orders.filter(
    (order) =>
      (!allowed || allowed.includes(order.status)) &&
      (status === "any" || order.status === status) &&
      (!needle ||
        `${order.id} ${order.customer} ${order.email}`.toLowerCase().includes(needle)),
  );

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: "Sales", href: "/" }, { label: "Orders" }]}
        title="Orders"
        description="1,284 orders · €48,210 in the last 30 days"
        actions={
          <>
            <Button icon={Download}>Export</Button>
            <Button variant="primary" icon={Plus} href="/orders/new">
              New order
            </Button>
          </>
        }
      />
      <PageTabs
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: "all", label: "All orders" },
          { value: "open", label: "Open", count: 86 },
          { value: "action", label: "Needs action", count: 12 },
          { value: "refunded", label: "Refunded" },
        ]}
        trailing={
          <Button
            variant="ghost"
            size="sm"
            icon={Plus}
            onClick={() => toast.success("View saved")}
          >
            Save view
          </Button>
        }
      />
      <DataTable
        caption="Orders"
        columns={orderColumns}
        rows={rows}
        getRowId={(order) => order.id}
        rowHref={(order) => `/orders/${order.id}`}
        defaultSort={{ columnId: "created", direction: "desc" }}
        pagination={{ pageSize: 10 }}
        columnToggle
        toolbar={
          <>
            <SearchInput
              value={query}
              onValueChange={setQuery}
              placeholder="Search orders, customers"
            />
            <FilterSelect
              label="Status"
              value={status}
              onValueChange={setStatus}
              options={[
                { value: "any", label: "Any" },
                { value: "paid", label: "Paid" },
                { value: "pending", label: "Pending" },
                { value: "shipped", label: "Shipped" },
                { value: "refunded", label: "Refunded" },
                { value: "draft", label: "Draft" },
              ]}
            />
            <FilterSelect
              label="Created"
              value={range}
              onValueChange={setRange}
              options={[
                { value: "7d", label: "Last 7 days" },
                { value: "30d", label: "Last 30 days" },
                { value: "all", label: "All time" },
              ]}
            />
            <Button variant="ghost" icon={ListFilter}>
              More filters
            </Button>
            <div className="ml-auto">
              <SegmentedControl
                label="View"
                value={view}
                onValueChange={setView}
                segments={[
                  { value: "table", label: "Table" },
                  { value: "board", label: "Board" },
                ]}
              />
            </div>
          </>
        }
        bulkActions={[
          {
            label: "Mark as paid",
            icon: Check,
            tone: "primary",
            onClick: (ids) => toast.success(`${ids.length} orders marked as paid`),
          },
          {
            label: "Print labels",
            icon: Printer,
            onClick: (ids) => toast(`Printing ${ids.length} labels`),
          },
          {
            label: "Delete",
            icon: Trash2,
            tone: "danger",
            onClick: (ids) => toast.error(`${ids.length} orders deleted`),
          },
        ]}
        rowActions={(order) => [
          { label: "Mark as paid", icon: Check, onSelect: () => toast.success(`#${order.id} marked as paid`) },
          { label: "Duplicate", icon: Copy, onSelect: () => toast(`#${order.id} duplicated`) },
          { kind: "separator" },
          { label: "Delete", icon: Trash2, tone: "danger", onSelect: () => toast.error(`#${order.id} deleted`) },
        ]}
        empty={
          <EmptyState
            title="No orders match"
            description="Try another search or clear the filters."
            action={
              <Button
                onClick={() => {
                  setQuery("");
                  setStatus("any");
                  setTab("all");
                }}
              >
                Clear filters
              </Button>
            }
          />
        }
      />
    </Page>
  );
}
