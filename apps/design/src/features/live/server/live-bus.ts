import { EventEmitter } from "node:events";

// In-process fan-out of project versions to open editors. One server process only:
// several processes would need Postgres LISTEN/NOTIFY instead.
const bus = new EventEmitter();
bus.setMaxListeners(0);

export function publishVersion(projectId: string, version: number) {
  bus.emit(projectId, version);
}

export function subscribeVersions(
  projectId: string,
  listener: (version: number) => void,
) {
  bus.on(projectId, listener);
  return () => {
    bus.off(projectId, listener);
  };
}
