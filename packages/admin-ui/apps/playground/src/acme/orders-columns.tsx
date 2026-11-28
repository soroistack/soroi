import type { Column } from "@kaarel/admin-ui";
import type { Order } from "./orders-data";
import { Badge, PersonCell } from "@kaarel/admin-ui";
import { money, orderDate, orderStatuses } from "./orders-data";

export const orderColumns: Column<Order>[] = [
  {
    id: "order",
    header: "Order",
    cell: (order) => `#${order.id}`,
    sortValue: (order) => Number(order.id),
    mono: true,
    hideable: false,
  },
  {
    id: "customer",
    header: "Customer",
    cell: (order) => <PersonCell name={order.customer} detail={order.email} />,
    sortValue: (order) => order.customer,
  },
  {
    id: "status",
    header: "Status",
    cell: (order) => {
      const status = orderStatuses[order.status];
      return <Badge tone={status.tone}>{status.label}</Badge>;
    },
    sortValue: (order) => order.status,
  },
  {
    id: "items",
    header: "Items",
    cell: (order) => order.items,
    sortValue: (order) => order.items,
    align: "end",
    hideBelow: "lg",
  },
  {
    id: "created",
    header: "Created",
    cell: (order) => orderDate.format(order.createdAt),
    sortValue: (order) => order.createdAt,
    hideBelow: "xl",
    className: "whitespace-nowrap",
  },
  {
    id: "email",
    header: "E-mail",
    cell: (order) => order.email,
    defaultHidden: true,
  },
  {
    id: "total",
    header: "Total",
    cell: (order) => (
      <span className="font-medium">{money.format(order.totalCents / 100)}</span>
    ),
    sortValue: (order) => order.totalCents,
    align: "end",
    className: "tabular-nums",
  },
];
