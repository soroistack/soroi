import { useState } from "react";
import {
  ActionList,
  BarChart,
  Button,
  Card,
  DataTable,
  FilterSelect,
  MetricCard,
  Page,
  PageHeader,
} from "@kaarel/admin-ui";
import { ArrowRight, Download } from "lucide-react";
import { orderColumns } from "./orders-columns";
import { orders } from "./orders-data";

const lastWeek = [52, 61, 57, 68, 66, 40, 38];
const thisWeek = [63, 75, 71, 80, 77, 52, 81];

const dashboardColumns = orderColumns.filter((column) => column.id !== "email");

export function DashboardPage() {
  const [range, setRange] = useState("30d");

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: "Overview" }]}
        title="Good afternoon, Kaarel"
        description="Last 30 days, compared with the 30 days before"
        actions={
          <>
            <FilterSelect
              value={range}
              onValueChange={setRange}
              options={[
                { value: "7d", label: "Last 7 days" },
                { value: "30d", label: "Last 30 days" },
                { value: "90d", label: "Last 90 days" },
              ]}
            />
            <Button icon={Download}>Export</Button>
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Revenue" value="€48,210" change={{ value: "12.4%", direction: "up" }} comparison="vs previous 30 days" />
        <MetricCard label="Orders" value="1,284" change={{ value: "8.1%", direction: "up" }} comparison="vs previous 30 days" />
        <MetricCard label="Average order" value="€37.55" change={{ value: "2.3%", direction: "down" }} comparison="vs previous 30 days" />
        <MetricCard label="New customers" value="312" change={{ value: "18.0%", direction: "up" }} comparison="vs previous 30 days" />
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card title="Revenue by day" action={<Button variant="link" href="/reports">Open report</Button>}>
          <BarChart
            headline="€38,960"
            detail="Nov 14 to Nov 27"
            legend={[
              { label: "This week", tone: "accent" },
              { label: "Last week", tone: "soft" },
            ]}
            bars={[
              ...lastWeek.map((value, index) => ({ label: `Nov ${14 + index}`, value: value * 40, tone: "soft" as const })),
              ...thisWeek.map((value, index) => ({ label: `Nov ${21 + index}`, value: value * 40 })),
            ]}
            formatValue={(value) => `€${value}`}
            axisLabels={["Nov 14", "Nov 21", "Today"]}
          />
        </Card>
        <Card title="Needs action" flush>
          <ActionList
            items={[
              { id: "payment", title: "12 orders waiting for payment", detail: "Oldest from Nov 22", tone: "warning", href: "/orders" },
              { id: "invoices", title: "3 invoices overdue", detail: "€1,240 outstanding", tone: "danger", href: "/invoices" },
              { id: "stock", title: "5 products low on stock", detail: "Linen tote bag has 2 left", tone: "info", href: "/products" },
              { id: "enquiry", title: "1 new business enquiry", detail: "Northwind OÜ · 2 hours ago", tone: "accent", href: "/customers" },
            ]}
          />
        </Card>
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Recent orders</h2>
        <DataTable
          caption="Recent orders"
          columns={dashboardColumns}
          rows={orders.slice(0, 4)}
          getRowId={(order) => order.id}
          rowHref={(order) => `/orders/${order.id}`}
        />
        <Button variant="link" href="/orders" className="self-start">
          View all 1,284 orders <ArrowRight />
        </Button>
      </section>
    </Page>
  );
}
