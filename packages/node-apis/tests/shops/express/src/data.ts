export type OrderStatus = "waiting" | "paid" | "sent";

export interface OrderLine {
  product: string;
  quantity: number;
  price: number;
}

export interface Order {
  id: number;
  status: OrderStatus;
  /** With VAT, in euros. */
  total: number;
  customer: { name: string; email: string; phone?: string };
  lines: OrderLine[];
  paidAt: Date | null;
}

export const orders: Order[] = [
  {
    id: 1042,
    status: "paid",
    total: 189.9,
    customer: { name: "Mari Tamm", email: "mari.tamm@example.com" },
    lines: [{ product: "AB-1042", quantity: 2, price: 94.95 }],
    paidAt: new Date("2027-01-14T09:30:00Z"),
  },
];
