import type { CommandGroup } from "@kaarel/admin-ui";
import { LayoutGrid, Plus, ShoppingBag, Users } from "lucide-react";
import { orders } from "./orders-data";

export const acmeCommands: CommandGroup[] = [
  {
    label: "Go to",
    items: [
      { id: "dashboard", label: "Dashboard", icon: LayoutGrid, href: "/" },
      { id: "orders", label: "Orders", icon: ShoppingBag, href: "/orders" },
      { id: "customers", label: "Customers", icon: Users, href: "/customers" },
      { id: "components", label: "Components", href: "/components" },
    ],
  },
  {
    label: "Orders",
    items: orders.slice(0, 8).map((order) => ({
      id: `order-${order.id}`,
      label: `#${order.id} ${order.customer}`,
      keywords: [order.email],
      hint: "Order",
      href: `/orders/${order.id}`,
    })),
  },
  {
    label: "Actions",
    items: [{ id: "new-order", label: "New order", icon: Plus, href: "/orders/new" }],
  },
];
