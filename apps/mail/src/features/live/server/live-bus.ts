import { EventEmitter } from "node:events";
import type { Mailbox } from "~/features/mailbox/server/schema";

// In-process fan-out to the open pages of one person: every page also shows what is unread at their other
// addresses. Mail runs as one process; several would need Postgres LISTEN/NOTIFY instead. The state lives
// on globalThis, so dev reloads keep one.
const store = globalThis as { mailLiveBus?: EventEmitter };
const bus = (store.mailLiveBus ??= new EventEmitter().setMaxListeners(0));

/** Something in this mailbox changed. */
export function publish(box: Pick<Mailbox, "userId" | "number">) {
  bus.emit(box.userId, { box: box.number });
}

export function subscribe(
  userId: string,
  listener: (event: { box: number }) => void,
) {
  bus.on(userId, listener);
  return () => {
    bus.off(userId, listener);
  };
}
