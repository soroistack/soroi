import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { orders } from "./data.ts";

const order = {
  type: "object",
  required: ["lines"],
  properties: {
    lines: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        required: ["product", "quantity"],
        properties: {
          product: { type: "string", maxLength: 20, description: "The code of the product." },
          quantity: { type: "integer", minimum: 1, maximum: 20 },
        },
      },
    },
    delivery: { type: "string", enum: ["home", "locker"], default: "home" },
  },
} as const;

async function requireKey(request: FastifyRequest, reply: FastifyReply) {
  if (request.headers["x-shop-key"] !== process.env.SHOP_KEY) return reply.code(401).send({ message: "Wrong key." });
}

function notFound(message: string) {
  return Object.assign(new Error(message), { statusCode: 404 });
}

export const app = Fastify();

app.get("/health", async () => ({ ok: true }));

app.register(
  async (shop) => {
    shop.addHook("onRequest", requireKey);

    shop.get<{ Querystring: { status?: "waiting" | "paid" | "sent"; page?: number } }>("/orders", async (request) => {
      const { page = 1 } = request.query;
      return { data: orders, page, total: orders.length };
    });

    /**
     * Place an order.
     *
     * The order waits 15 minutes for its payment.
     */
    shop.post("/orders", { schema: { body: order } }, async (_request, reply) => {
      reply.code(201);
      return orders[0]!;
    });

    shop.route<{ Params: { id: number } }>({
      method: "GET",
      url: "/orders/:id",
      handler: async (request) => {
        const found = orders.find((one) => one.id === request.params.id);
        if (!found) throw notFound("There is no such order.");
        return found;
      },
    });

    shop.delete<{ Params: { id: number } }>("/orders/:id", async (_request, reply) => reply.code(204).send());

    /** @hidden */
    shop.post("/recount", async () => ({ ok: true }));
  },
  { prefix: "/api" },
);
