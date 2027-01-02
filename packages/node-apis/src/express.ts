import type { IncomingMessage, ServerResponse } from "node:http";
import { docsPage, type Settings } from "./docs-page.ts";
import { originOf, pathnameOf } from "./request-origin.ts";

type Request = IncomingMessage & { originalUrl: string };

export function apis(settings: Settings<Request>) {
  return async (request: Request, response: ServerResponse, next: (error?: unknown) => void): Promise<void> => {
    const page = await docsPage(settings, request, pathnameOf(request.originalUrl), originOf(request));
    if (!page) return next();
    response.writeHead(page.status, page.headers).end(page.body);
  };
}
