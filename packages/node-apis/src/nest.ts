import type { IncomingMessage } from "node:http";
import { docsPage, type Settings } from "./docs-page.ts";
import { originOf, pathnameOf } from "./request-origin.ts";

type Show = (request: IncomingMessage, response: unknown) => Promise<void>;

interface NestApp {
  getHttpAdapter(): {
    get(path: string, show: Show): unknown;
    setHeader(response: unknown, name: string, value: string): unknown;
    reply(response: unknown, body: unknown, status?: number): unknown;
  };
}

export function apis(app: NestApp, { path = "docs", ...settings }: Settings<IncomingMessage> & { path?: string }): void {
  const adapter = app.getHttpAdapter();
  const base = `/${path.replace(/^\/|\/$/g, "")}`;
  const show: Show = async (request, response) => {
    const message = "raw" in request ? (request.raw as IncomingMessage) : request;
    const page = await docsPage(settings, request, pathnameOf(message.url ?? base), originOf(message));
    if (!page) {
      adapter.reply(response, { message: "Not Found", statusCode: 404 }, 404);
      return;
    }
    for (const [name, value] of Object.entries(page.headers)) adapter.setHeader(response, name, value);
    adapter.reply(response, page.body, page.status);
  };
  for (const file of ["", "/apis.js", "/apis.css", "/apis.json"]) adapter.get(base + file, show);
}
