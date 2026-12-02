import { sendCookies } from "@soroi/auth/tanstack";
import { auth } from "~/features/accounts/server/auth";
import { subscribeChanges } from "~/features/live/server/live-bus";

// Server-sent events: a "change" event after every write in the session's active workspace.
export async function handleLiveRequest(request: Request) {
  const api = auth.withRequest(request);
  const user = await api.user();
  const current = user ? await api.workspaces.current() : null;
  // A read can renew the shared session. The new cookie must go out with this response.
  sendCookies(api.headers);
  if (!current) return new Response("Sign in to continue.", { status: 401 });

  return liveResponse(request.signal, current.workspace.id);
}

export function liveResponse(signal: AbortSignal, workspaceId: string) {
  const encoder = new TextEncoder();
  let cleanup: (() => void) | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      send("retry: 2000\n\n");
      const unsubscribe = subscribeChanges(workspaceId, () =>
        send("event: change\ndata: 1\n\n"),
      );
      // Proxies close quiet connections, so a comment goes out every 25 seconds.
      const ping = setInterval(() => send(": ping\n\n"), 25_000);
      cleanup = () => {
        clearInterval(ping);
        unsubscribe();
      };
      signal.addEventListener("abort", () => {
        cleanup?.();
        controller.close();
      });
    },
    cancel() {
      cleanup?.();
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
