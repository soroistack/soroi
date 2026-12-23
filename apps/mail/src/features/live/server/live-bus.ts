import { EventEmitter } from "node:events";

/** What changed. Without a thread the whole mailbox did, like during an import. */
export type LiveEvent = { threadId?: string };

// In-process fan-out to the open pages of one mailbox. Mail runs as one process; several would
// need Postgres LISTEN/NOTIFY instead. The state lives on globalThis, so dev reloads keep one.
const store = globalThis as { mailLiveBus?: EventEmitter };
const bus = (store.mailLiveBus ??= new EventEmitter().setMaxListeners(0));

export function publish(mailboxId: string, event: LiveEvent) {
  bus.emit(mailboxId, event);
}

export function subscribe(
  mailboxId: string,
  listener: (event: LiveEvent) => void,
) {
  bus.on(mailboxId, listener);
  return () => {
    bus.off(mailboxId, listener);
  };
}
