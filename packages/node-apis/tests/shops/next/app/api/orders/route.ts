import { z } from "zod";
import { answering, requireKey, ShopError } from "../../../lib/answer.ts";
import { orders } from "../../../lib/data.ts";

const newOrder = z.object({
  lines: z.array(z.object({ product: z.string().max(20), quantity: z.number().int().min(1).max(20) })).min(1),
  delivery: z.enum(["home", "locker"]),
});

export const GET = answering(async (request) => {
  requireKey(request);
  const { searchParams } = new URL(request.url);
  const page = Number(searchParams.get("page") ?? 1);
  return Response.json({ data: orders, page, total: orders.length });
});

/**
 * Place an order.
 *
 * The order waits 15 minutes for its payment.
 */
export const POST = answering(async (request) => {
  requireKey(request);
  const order = newOrder.safeParse(await request.json());
  if (!order.success) throw new ShopError(422, "Some fields are wrong.");
  return Response.json(orders[0], { status: 201 });
});
