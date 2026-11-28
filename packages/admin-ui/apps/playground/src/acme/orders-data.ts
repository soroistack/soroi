import type { BadgeTone } from "@kaarel/admin-ui";

export type OrderStatus = "paid" | "pending" | "shipped" | "refunded" | "draft";

export interface Order {
  id: string;
  customer: string;
  email: string;
  status: OrderStatus;
  items: number;
  createdAt: Date;
  totalCents: number;
}

export const orderStatuses: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  paid: { label: "Paid", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  shipped: { label: "Shipped", tone: "info" },
  refunded: { label: "Refunded", tone: "danger" },
  draft: { label: "Draft", tone: "neutral" },
};

const designed: Order[] = [
  { id: "10482", customer: "Mari Tamm", email: "mari.tamm@gmail.com", status: "paid", items: 3, createdAt: new Date("2026-11-27T14:32"), totalCents: 18400 },
  { id: "10481", customer: "Jonas Berg", email: "jonas@berg.dev", status: "pending", items: 1, createdAt: new Date("2026-11-27T13:05"), totalCents: 4990 },
  { id: "10480", customer: "Liis Kask", email: "liis.kask@outlook.com", status: "shipped", items: 2, createdAt: new Date("2026-11-27T11:48"), totalCents: 12640 },
  { id: "10479", customer: "Andres Põld", email: "andres@pold.ee", status: "paid", items: 5, createdAt: new Date("2026-11-26T18:22"), totalCents: 41200 },
  { id: "10478", customer: "Northwind OÜ", email: "orders@northwind.ee", status: "pending", items: 12, createdAt: new Date("2026-11-26T16:10"), totalCents: 198000 },
  { id: "10477", customer: "Kristi Org", email: "kristi.org@gmail.com", status: "refunded", items: 1, createdAt: new Date("2026-11-26T09:41"), totalCents: 5900 },
  { id: "10476", customer: "Rein Saar", email: "rein@saar.io", status: "shipped", items: 2, createdAt: new Date("2026-11-25T20:03"), totalCents: 8850 },
  { id: "10475", customer: "Elina Mets", email: "elina.mets@icloud.com", status: "draft", items: 1, createdAt: new Date("2026-11-25T15:17"), totalCents: 3200 },
  { id: "10474", customer: "Sander Uus", email: "sander@uus.ee", status: "paid", items: 4, createdAt: new Date("2026-11-25T12:30"), totalCents: 23680 },
  { id: "10473", customer: "Helen Lill", email: "helen.lill@gmail.com", status: "pending", items: 1, createdAt: new Date("2026-11-24T19:55"), totalCents: 2490 },
];

const names = ["Toomas Kivi", "Kadri Rebane", "Marko Lepp", "Triin Koppel", "Ott Sepp", "Piret Kuusk", "Margus Ilves", "Anu Vaher"];
const statuses: OrderStatus[] = ["paid", "shipped", "paid", "pending", "paid", "refunded", "shipped"];

// More rows so pagination has pages. Values derive from the index, so every load is the same.
const generated: Order[] = Array.from({ length: 34 }, (_, index) => {
  const name = names[index % names.length] ?? "Customer";
  return {
    id: String(10472 - index),
    customer: name,
    email: `${name.split(" ")[0]?.toLowerCase()}@example.ee`,
    status: statuses[index % statuses.length] ?? "paid",
    items: (index % 6) + 1,
    createdAt: new Date(Date.UTC(2026, 10, 24 - Math.floor(index / 3), 8 + (index % 12), (index * 7) % 60)),
    totalCents: 1500 + ((index * 3779) % 40000),
  };
});

export const orders: Order[] = [...designed, ...generated];

export const money = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });

export const orderDate = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
