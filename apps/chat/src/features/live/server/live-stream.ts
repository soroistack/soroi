import { subscribe } from "~/features/live/server/live-bus";
import { auth } from "~/platform/auth";

// Server-sent events for the person's open pages: one JSON event per change in their workspace.
export async function handleLiveRequest(request: Request) {
  const user = await auth.user();
  if (!user) return new Response("Sign in first.", { status: 401 });
  const current = await auth.workspaces.current();
  if (!current) return new Response("Pick a workspace first.", { status: 403 });

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };
      send("retry: 3000\n\n");
      const unsubscribe = subscribe(current.workspace.id, user.id, (event) =>
        send(`data: ${JSON.stringify(event)}\n\n`),
      );
      // Proxies close quiet connections, so a comment goes out every 25 seconds.
      const ping = setInterval(() => send(": ping\n\n"), 25_000);
      cleanup = () => {
        clearInterval(ping);
        unsubscribe();
      };
      request.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // Already closed.
        }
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
      "X-Accel-Buffering": "no",
    },
  });
}
