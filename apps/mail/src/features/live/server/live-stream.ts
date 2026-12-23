import { eventStream } from "~/features/live/server/event-stream";
import { subscribe } from "~/features/live/server/live-bus";
import { requestMailbox } from "~/features/mailbox/server/request-mailbox";

// Server-sent events for the person's open pages: one event per change in their mailbox.
export async function handleLiveRequest(request: Request) {
  const { mailbox } = await requestMailbox(request);
  if (!mailbox) return new Response("Sign in first.", { status: 401 });
  return eventStream(request, (send) => subscribe(mailbox.id, send));
}
