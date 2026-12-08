import { memberHue } from "@soroi/suite";
import { subscribe } from "~/features/live/server/live-bus";
import { join, leave, othersOn } from "~/features/live/server/presence";
import { accessTo, shareByToken } from "~/features/prototypes/server/service";
import { colorFromHeaders, viewerFromHeaders } from "~/platform/auth";
import { db } from "~/platform/db";

function hueOf(text: string) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

// The board version and who is looking, or null without access.
async function opener(request: Request, prototypeId: string) {
  const viewer = await viewerFromHeaders(request.headers);
  let version: number | null = null;
  const token = new URL(request.url).searchParams.get("share");
  if (token) {
    const found = await shareByToken(db, token);
    if (found?.prototype.id === prototypeId) version = found.prototype.version;
  }
  if (version === null && viewer) {
    const found = await accessTo(db, prototypeId, {
      userId: viewer.id,
      workspaceId: viewer.workspaceId,
    });
    version = found?.prototype.version ?? null;
  }
  if (version === null) return null;
  if (!viewer)
    return { version, name: "Guest", hue: hueOf(String(Math.random())) };
  const color = await colorFromHeaders(request.headers, viewer);
  return {
    version,
    name: viewer.name.split(" ")[0] || viewer.name,
    hue: color ? memberHue(color) : hueOf(viewer.id),
  };
}

// Server-sent events for one open board: "hello" with this tab's cursor session, then "live"
// events: new versions, the other people's cursors and who left.
export async function handleLiveRequest(request: Request, prototypeId: string) {
  if (!/^[0-9a-f-]{36}$/.test(prototypeId))
    return new Response("Not found.", { status: 404 });
  const start = await opener(request, prototypeId);
  if (!start) return new Response("Not found.", { status: 404 });

  const encoder = new TextEncoder();
  const session = join(prototypeId, { name: start.name, hue: start.hue });
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: unknown) =>
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      send("hello", { session: session.id, key: session.key });
      send("live", { type: "version", version: start.version });
      for (const other of othersOn(prototypeId, session.id))
        send("live", other);
      const unsubscribe = subscribe(prototypeId, (event) => {
        if ("session" in event && event.session === session.id) return;
        send("live", event);
      });
      // Proxies close quiet connections, so a comment goes out every 25 seconds.
      const ping = setInterval(
        () => controller.enqueue(encoder.encode(": ping\n\n")),
        25_000,
      );
      cleanup = () => {
        clearInterval(ping);
        unsubscribe();
        leave(session.id);
      };
      request.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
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
