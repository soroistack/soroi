import { EventEmitter } from "node:events";

// In-process fan-out of workspace changes to open boards. One server process only:
// several processes would need Postgres LISTEN/NOTIFY instead.
const bus = new EventEmitter();
bus.setMaxListeners(0);

export function publishChange(workspaceId: string) {
  bus.emit(workspaceId);
}

export function subscribeChanges(workspaceId: string, listener: () => void) {
  bus.on(workspaceId, listener);
  return () => {
    bus.off(workspaceId, listener);
  };
}
