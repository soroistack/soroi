import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { orders } from "./data.ts";

const requireToken = createMiddleware(async (c, next) => {
  const token = c.req.header("Authorization")?.replace("Bearer ", "");
  if (token !== process.env.SHOP_TOKEN) return c.json({ message: "Sign in first." }, 401);
  await next();
});

const search = z.object({ status: z.enum(["waiting", "paid", "sent"]).optional(), page: z.coerce.number().int().min(1).default(1) });

const newOrder = z.object({
  lines: z.array(z.object({ product: z.string().max(20), quantity: z.number().int().min(1).max(20) })).min(1),
  delivery: z.enum(["home", "locker"]),
});

function orderWith(id: string) {
  const order = orders.find((one) => one.id === Number(id));
  if (!order) throw new HTTPException(404, { message: "There is no such order." });
  return order;
}

export const ordersApi = new Hono()
  .use(requireToken)
  .get("/", zValidator("query", search), (c) => {
    const { page } = c.req.valid("query");
    return c.json({ data: orders, page, total: orders.length });
  })
  /**
   * Place an order.
   *
   * The order waits 15 minutes for its payment.
   */
  .post("/", zValidator("json", newOrder), (c) => c.json(orders[0]!, 201))
  .get("/:id{[0-9]+}", (c) => c.json(orderWith(c.req.param("id"))))
  .delete("/:id{[0-9]+}", (c) => {
    orderWith(c.req.param("id"));
    return c.body(null, 204);
  })
  /** @hidden */
  .post("/recount", (c) => c.json({ ok: true }));
