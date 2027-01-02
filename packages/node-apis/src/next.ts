import { docsPage, type Settings } from "./docs-page.ts";

const FILES = ["apis.js", "apis.css", "apis.json"];

export function apis(settings: Settings<Request>) {
  return async (request: Request, { params }: { params: Promise<{ file?: string[] }> }): Promise<Response> => {
    const { file = [] } = await params;
    const { origin, pathname } = new URL(request.url);
    const isPage = file.length === 0 || (file.length === 1 && FILES.includes(file[0]!));
    const page = isPage ? await docsPage(settings, request, pathname, origin) : undefined;
    return page ? new Response(page.body, page) : new Response("Not Found", { status: 404 });
  };
}
