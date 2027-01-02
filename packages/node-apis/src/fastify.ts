import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { docsPage, type Settings } from "./docs-page.ts";
import { originOf, pathnameOf } from "./request-origin.ts";

export async function apis(app: FastifyInstance, settings: Settings<FastifyRequest>): Promise<void> {
  const show = async (request: FastifyRequest, reply: FastifyReply) => {
    const page = await docsPage(settings, request, pathnameOf(request.originalUrl), originOf(request.raw));
    return page ? reply.code(page.status).headers(page.headers).send(page.body) : reply.callNotFound();
  };
  app.get("/", show);
  app.get("/:file(^apis\\.(?:js|css|json)$)", show);
}
