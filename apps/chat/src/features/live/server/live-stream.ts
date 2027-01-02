import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { subscribe } from "~/features/live/server/live-bus";
import { personalActor } from "~/features/personal/server/actor";
import { opensAllSpaces } from "~/features/spaces/server/app-access";
import { auth } from "~/platform/auth";

// Server-sent events for the person's open pages: one JSON event per change in their workspace,
// plus an "elsewhere" event when another of their workspaces gets a message. A browser also gets
// the changes in the person's personal chats, marked as personal.
export async function handleLiveRequest(request: Request) {
  const signedIn = await auth.session();
  if (!signedIn) return new Response("Sign in first.", { status: 401 });
  const { user } = signedIn;
  const personal = personalActor(signedIn);
  const everything = opensAllSpaces(signedIn);
  const [current, workspaces] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
  ]);
  if (!current && !personal)
    return new Response("Pick a workspace first.", { status: 403 });
  const others = workspaces
    .map((row) => row.workspace.id)
    .filter((id) => id !== current?.workspace.id);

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
      const unsubscribes = [
        ...(current
          ? [
              subscribe(current.workspace.id, user.id, (event) =>
                send(`data: ${JSON.stringify(event)}\n\n`),
              ),
            ]
          : []),
        ...(personal
          ? [
              subscribe(PERSONAL_SPACE, user.id, (event) =>
                send(
                  `data: ${JSON.stringify({ ...event, audience: null, personal: true })}\n\n`,
                ),
              ),
            ]
          : []),
        // In a browser, other workspaces only say that their unread count may have changed, never what.
        ...others.map((workspaceId) =>
          subscribe(workspaceId, user.id, (event) => {
            if (everything) send(`data: ${JSON.stringify(event)}\n\n`);
            else if (event.kind === "message" || event.kind === "read")
              send(`data: ${JSON.stringify({ kind: "elsewhere" })}\n\n`);
          }),
        ),
      ];
      // Proxies close quiet connections, so a comment goes out every 25 seconds.
      const ping = setInterval(() => send(": ping\n\n"), 25_000);
      cleanup = () => {
        clearInterval(ping);
        for (const unsubscribe of unsubscribes) unsubscribe();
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
