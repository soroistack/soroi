export class ShopError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function requireKey(request: Request) {
  if (request.headers.get("x-shop-key") !== process.env.SHOP_KEY) throw new ShopError(401, "Wrong key.");
}

type Handler<Context> = (request: Request, context: Context) => Promise<Response>;

export function answering<Context>(handler: Handler<Context>): Handler<Context> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof ShopError) return Response.json({ message: error.message }, { status: error.status });
      return Response.json({ message: "Something went wrong." }, { status: 500 });
    }
  };
}
