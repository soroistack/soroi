import { EventEmitter } from "node:events";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";

export type LiveEvent = {
  workspaceId: string;
  // Empty for workspace-wide changes, like a new emoji.
  channelId: string;
  // Only these people get the event. Null: everyone in the workspace, and nobody in the personal space.
  audience: string[] | null;
  kind: "message" | "channel" | "read" | "emoji" | "call";
  messageId?: string;
  parentId?: string | null;
};

// In-process fan-out to the open pages. Chat runs as one process; several would need
// Postgres LISTEN/NOTIFY instead. The emitter lives on globalThis, so dev reloads keep one.
const store = globalThis as { chatLiveBus?: EventEmitter };
const bus = (store.chatLiveBus ??= new EventEmitter().setMaxListeners(0));

export function publish(event: LiveEvent) {
  bus.emit(event.workspaceId, event);
}

export function subscribe(
  workspaceId: string,
  userId: string,
  listener: (event: LiveEvent) => void,
) {
  const filtered = (event: LiveEvent) => {
    if (event.audience?.includes(userId) ?? workspaceId !== PERSONAL_SPACE)
      listener(event);
  };
  bus.on(workspaceId, filtered);
  return () => {
    bus.off(workspaceId, filtered);
  };
}
