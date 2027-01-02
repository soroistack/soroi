import { EventEmitter } from "node:events";
import type { Mailbox } from "~/features/mailbox/server/schema";

const store = globalThis as { mailLiveBus?: EventEmitter };
const bus = (store.mailLiveBus ??= new EventEmitter().setMaxListeners(0));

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
