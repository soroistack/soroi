import { EventEmitter } from "node:events";

export type LiveEvent = {
  workspaceId: string;
  conversationId: string;
  number: number;
  // The widget visitor of the conversation, if it came from the widget.
  visitorHash: string | null;
  kind: "message" | "conversation" | "inbox";
};

// In-process fan-out to the open pages and widgets. Support runs as one process; several would
// need Postgres LISTEN/NOTIFY instead. The state lives on globalThis, so dev reloads keep one.
const store = globalThis as {
  supportLiveBus?: EventEmitter;
  supportVisitorsOnline?: Map<string, number>;
};
const bus = (store.supportLiveBus ??= new EventEmitter().setMaxListeners(0));
const online = (store.supportVisitorsOnline ??= new Map<string, number>());

export function publish(event: LiveEvent) {
  bus.emit(`team:${event.workspaceId}`, event);
  if (event.visitorHash) bus.emit(`visitor:${event.visitorHash}`, event);
}

export function subscribeTeam(
  workspaceId: string,
  listener: (event: LiveEvent) => void,
) {
  bus.on(`team:${workspaceId}`, listener);
  return () => {
    bus.off(`team:${workspaceId}`, listener);
  };
}

// A visitor with an open widget sees replies live, so they get no e-mail for them.
export function subscribeVisitor(
  visitorHash: string,
  listener: (event: LiveEvent) => void,
) {
  bus.on(`visitor:${visitorHash}`, listener);
  online.set(visitorHash, (online.get(visitorHash) ?? 0) + 1);
  return () => {
    bus.off(`visitor:${visitorHash}`, listener);
    const left = (online.get(visitorHash) ?? 1) - 1;
    if (left > 0) online.set(visitorHash, left);
    else online.delete(visitorHash);
  };
}

export function isVisitorOnline(visitorHash: string | null) {
  return visitorHash ? (online.get(visitorHash) ?? 0) > 0 : false;
}
