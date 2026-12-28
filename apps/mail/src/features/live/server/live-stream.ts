import { eventStream } from "~/features/live/server/event-stream";
import { subscribe } from "~/features/live/server/live-bus";
import { requestUser } from "~/features/mailbox/server/request-mailbox";

// Server-sent events for the person's open pages: one event per change in one of their mailboxes.
export async function handleLiveRequest(request: Request) {
  const { user } = await requestUser(request);
  if (!user) return new Response("Sign in first.", { status: 401 });
  return eventStream(request, (send) => subscribe(user.id, send));
}
