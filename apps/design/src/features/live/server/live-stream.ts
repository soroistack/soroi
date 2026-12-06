import { subscribeVersions } from "~/features/live/server/live-bus";
import { accessTo, shareByToken } from "~/features/prototypes/server/service";
import { viewerFromHeaders } from "~/platform/auth";
import { db } from "~/platform/db";

async function currentVersion(request: Request, prototypeId: string) {
  const token = new URL(request.url).searchParams.get("share");
  if (token) {
    const found = await shareByToken(db, token);
    if (found?.prototype.id === prototypeId) return found.prototype.version;
  }
  const viewer = await viewerFromHeaders(request.headers);
  if (!viewer) return null;
  const found = await accessTo(db, prototypeId, {
    userId: viewer.id,
    workspaceId: viewer.workspaceId,
  });
  return found?.prototype.version ?? null;
}

// Server-sent events: "version" with the prototype's version after every change.
export async function handleLiveRequest(request: Request, prototypeId: string) {
  if (!/^[0-9a-f-]{36}$/.test(prototypeId))
    return new Response("Not found.", { status: 404 });
  const start = await currentVersion(request, prototypeId);
  if (start === null) return new Response("Not found.", { status: 404 });

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      send(`event: version\ndata: ${start}\n\n`);
      const unsubscribe = subscribeVersions(prototypeId, (version) =>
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
