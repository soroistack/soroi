import { subscribeVersions } from "~/features/live/server/live-bus";
import { getProjectBySlug } from "~/features/projects/server/service";
import { viewerFromHeaders } from "~/platform/auth";
import { db } from "~/platform/db";

// Server-sent events: "version" with the project's version after every save.
export async function handleLiveRequest(request: Request, slug: string) {
  const viewer = await viewerFromHeaders(request.headers);
  if (!viewer?.workspaceId)
    return new Response("Sign in to continue.", { status: 401 });
  const found = await getProjectBySlug(db, slug, viewer.workspaceId);
  if (!found) return new Response("Project not found.", { status: 404 });

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      send(`event: version\ndata: ${found.version}\n\n`);
      const unsubscribe = subscribeVersions(found.id, (version) =>
        send(`event: version\ndata: ${version}\n\n`),
      );
      // Proxies close quiet connections, so a comment goes out every 25 seconds.
      const ping = setInterval(() => send(": ping\n\n"), 25_000);
      cleanup = () => {
        clearInterval(ping);
        unsubscribe();
      };
      request.signal.addEventListener("abort", () => {
        cleanup();
        controller.close();
      });
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
