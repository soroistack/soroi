// A server-sent event stream that sends one JSON event per change, with a ping against idle proxies.
export function eventStream(
  request: Request,
  subscribe: (send: (data: unknown) => void) => () => void,
  headers: Record<string, string> = {},
) {
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };
      write("retry: 3000\n\n");
      const unsubscribe = subscribe((data) =>
        write(`data: ${JSON.stringify(data)}\n\n`),
      );
      // Proxies close quiet connections, so a comment goes out every 25 seconds.
      const ping = setInterval(() => write(": ping\n\n"), 25_000);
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
      ...headers,
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
