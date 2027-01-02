import { Router } from "express";
import { z } from "zod";
import { orders } from "./data.ts";
import { NotFoundError, ShopError } from "./errors.ts";
import { validate } from "./validate.ts";

const Line = z.object({
  product: z.string().max(20).describe("The code of the product."),
  quantity: z.number().int().min(1).max(20),
});

const NewOrder = z.object({
  customer: z.object({ name: z.string().min(1), email: z.email(), phone: z.string().optional() }),
  lines: z.array(Line).min(1),
  delivery: z.enum(["home", "locker"]).default("home"),
  /** Text for the driver. */
  note: z.string().max(200).nullish(),
});

const isOpen = () => new Date().getHours() < 22;

function findOrder(id: number) {
  const order = orders.find((one) => one.id === id);
  if (!order) throw new NotFoundError("Order");
  return order;
}

export const ordersRouter = Router();

ordersRouter.get("/", (req, res) => {
  const { status } = req.query;
  const page = Number(req.query.page ?? 1);
  res.json({ data: orders.filter((order) => !status || order.status === status), page, total: orders.length });
});

/**
 * Place an order.
 *
 * The order waits 15 minutes for its payment.
 *
 * @input delivery Where the driver brings it. Example: locker
 * @field status Changes to paid when the bank confirms.
 */
ordersRouter.post("/", validate("body", NewOrder), (_req, res) => {
  if (!isOpen()) throw new ShopError(409, "The shop is closed.");
  res.status(201).json(orders[0]);
});

ordersRouter.get("/:id", (req, res) => {
  res.json(findOrder(Number(req.params.id)));
});

ordersRouter.delete("/:id", (req, res) => {
  findOrder(Number(req.params.id));
  res.sendStatus(204);
});

/** @hidden */
ordersRouter.post("/:id/recount", (_req, res) => {
  res.json({ ok: true });
});
