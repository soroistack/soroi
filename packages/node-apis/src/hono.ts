import { type Context, Hono } from "hono";
import { docsPage, type Settings } from "./docs-page.ts";

export function apis(settings: Settings<Context>): Hono {
  const show = async (context: Context) => {
    const { origin, pathname } = new URL(context.req.url);
    const page = await docsPage(settings, context, pathname, origin);
    return page ? new Response(page.body, page) : context.notFound();
  };
  return new Hono().get("/", show).get("/:file{apis\\.(?:js|css|json)}", show);
}
