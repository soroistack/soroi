import { createFileRoute } from "@tanstack/react-router";
import {
  checkDevice,
  DEVICE_REMOVED,
} from "~/features/e2e/server/e2e-procedure";
import { listen } from "~/features/relay/server/relay-hub";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

// Server-sent events for devices that hold vault keys: "request" asks for an answer through
// e2e.relay.respond, "done" says another device answered. A comment every 25 s keeps proxies open.
async function stream(request: Request) {
  const user = await auth.user();
  if (!user) return new Response("Sign in first.", { status: 401 });
  if (!(await checkDevice(db)).ok) {
    return new Response(DEVICE_REMOVED, { status: 401 });
  }
  const encoder = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          stop();
        }
      };
      const unlisten = listen(user.id, {
        send: (event, data) =>
          write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
      });
      const beat = setInterval(() => write(": ping\n\n"), 25_000);
      stop = () => {
        clearInterval(beat);
        unlisten();
      };
      request.signal.addEventListener("abort", () => {
        stop();
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      });
      write(": ready\n\n");
    },
    cancel() {
      stop();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}

export const Route = createFileRoute("/api/relay/listen")({
  server: { handlers: { GET: ({ request }) => stream(request) } },
});
