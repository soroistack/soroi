import { answering, requireKey, ShopError } from "../../../../lib/answer.ts";
import { orders } from "../../../../lib/data.ts";

type Context = { params: Promise<{ id: string }> };

export const GET = answering<Context>(async (request, { params }) => {
  requireKey(request);
  const { id } = await params;
  const order = orders.find((one) => one.id === Number(id));
  if (!order) throw new ShopError(404, "There is no such order.");
  return Response.json(order);
});

export const DELETE = answering<Context>(async (request) => {
  requireKey(request);
  return new Response(null, { status: 204 });
});

/** @hidden */
export const PATCH = answering<Context>(async () => Response.json({ ok: true }));
