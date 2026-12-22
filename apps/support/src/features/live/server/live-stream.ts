import { eventStream } from "~/features/live/server/event-stream";
import { subscribeTeam } from "~/features/live/server/live-bus";
import { auth } from "~/platform/auth";

// Server-sent events for the team's open pages: one event per change in their workspace.
export async function handleLiveRequest(request: Request) {
  const user = await auth.user();
  if (!user) return new Response("Sign in first.", { status: 401 });
  const current = await auth.workspaces.current();
  if (!current) return new Response("Pick a workspace first.", { status: 403 });
  return eventStream(request, (send) =>
    subscribeTeam(current.workspace.id, (event) =>
      send({ kind: event.kind, number: event.number }),
    ),
  );
}
